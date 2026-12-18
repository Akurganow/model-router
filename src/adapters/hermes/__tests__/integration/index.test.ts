import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
	createScriptedScoring,
	type Step,
} from "#adapters/hermes/__tests__/support/fakes.ts";
import { modelsReport } from "#adapters/hermes/report.ts";
import { readRequest } from "#adapters/hermes/request.ts";
import { routeRequest } from "#adapters/hermes/route.ts";
import {
	OPENAI_REPLY,
	scoringReply,
	systemOneAnswer,
	withPredicates,
} from "#core/__tests__/support/replies.ts";
import { buildPrompt, DEFAULT_ROLE, ROLE_CAP } from "#core/brief/brief.ts";
import { ROUTING_LIMIT_MS } from "#core/scoring/limit.ts";
import type { Fetch } from "#core/scoring/transport/send.ts";
import { createFakeClock } from "#utils/__tests__/support/fake-clock.ts";

const FIXTURES = join(
	import.meta.dirname,
	"..",
	"..",
	"..",
	"..",
	"..",
	"plugins",
	"model-router-hermes",
	"tests",
	"fixtures",
);
type Fixture = {
	description: string;
	request: unknown;
	jev: Step[];
	response: unknown;
};
const fixtures = readdirSync(FIXTURES)
	.filter((name) => name.endsWith(".json"))
	.sort()
	.map((name) => ({
		name,
		fixture: JSON.parse(readFileSync(join(FIXTURES, name), "utf8")) as Fixture,
	}));

// A setting that is not valid shuts the request before the deadline starts, so no timer runs.
const BEFORE_DEADLINE = ["unknown-provider.json"];

function run(request: unknown, steps: readonly Step[]) {
	const time = createFakeClock();
	const scoring = createScriptedScoring(steps, time.fire);
	const response = routeRequest(request, {
		fetchFn: scoring.fetch,
		clock: time.clock,
	});
	return { response, scoring, time };
}

describe("protocol fixtures", () => {
	it("holds the cases the protocol names", () => {
		const names = fixtures.map(({ name }) => name.replace(/\.json$/, ""));
		for (const wanted of [
			"l0-routed",
			"l1-routed",
			"l2-routed",
			"config-effort-l0",
			"small-model-unset",
			"large-model-unset",
			"key-unset",
			"bad-reply",
			"timeout",
			"fallback-auto",
			"caller-effort-l2",
			"caller-effort-over-config",
			"description-sent",
		])
			assert.ok(names.includes(wanted), wanted);
	});

	for (const { name, fixture } of fixtures)
		it(`${name}: ${fixture.description}`, async () => {
			const { response, scoring, time } = run(fixture.request, fixture.jev);
			assert.deepEqual(await response, fixture.response);
			assert.deepEqual(
				scoring.hosts,
				fixture.jev.map((step) => step.host),
			);
			const { budgetMs } = fixture.request as { budgetMs?: number };
			const timed =
				typeof budgetMs === "number" &&
				budgetMs > 0 &&
				!BEFORE_DEADLINE.includes(name);
			assert.deepEqual(time.delays(), timed ? [budgetMs] : []);
			assert.equal(time.live(), 0);
		});
});

const REQUEST = {
	task: "Rename the helper.",
	context: "The helper lives in util.ts.",
	provider: "typesafe",
	keys: { typesafe: "typesafe-key" },
	budgetMs: ROUTING_LIMIT_MS,
	slotModels: { small: "openai/small", large: "openai/large" },
	keptEffort: null,
	description: "Rename one helper",
};
const FAILED_SKIP = { outcome: "skip", line: "model-router skipped, failed" };
const ONE = [
	{ host: "api.typesafe.ai", reply: { levels: { tier: 1, work: 1 } } },
] satisfies Step[];

describe("the request to Jev", () => {
	it("asks once for both parts, with the default role and the task and context", async () => {
		const { response, scoring } = run(REQUEST, ONE);
		await response;
		assert.equal(scoring.bodies.length, 1);
		const [body] = scoring.bodies as {
			state: unknown;
			questions: Record<string, unknown>;
		}[];
		assert.deepEqual(Object.keys(body?.questions ?? {}), [
			"tier",
			"work",
			"judgment",
			"visible",
		]);
		assert.deepEqual(body?.state, {
			role: DEFAULT_ROLE,
			description: REQUEST.description,
			task: buildPrompt(REQUEST.task, REQUEST.context),
		});
	});

	it("masks a key and cuts an over-long text in the description", async () => {
		for (const [description, sent] of [
			[
				"Fix the deploy, TOKEN=abc123def456 in .env",
				"Fix the deploy, TOKEN=*** in .env",
			],
			["x".repeat(100_000), "x".repeat(ROLE_CAP)],
			["  two\n\n  lines  ", "two lines"],
		]) {
			const { response, scoring } = run({ ...REQUEST, description }, ONE);
			await response;
			const [body] = scoring.bodies as { state: { description: unknown } }[];
			assert.equal(body?.state.description, sent);
		}
	});

	for (const description of [undefined, null, 7, ["a"], { a: 1 }, "  "])
		it(`sends an empty description for a description of ${JSON.stringify(description)}`, async () => {
			const { response, scoring } = run({ ...REQUEST, description }, ONE);
			await response;
			const [body] = scoring.bodies as { state: { description: unknown } }[];
			assert.equal(body?.state.description, "");
		});

	it("masks a key shaped string in the task", async () => {
		const { response, scoring } = run(
			{ ...REQUEST, task: "use API_KEY=Zq9fK2mTvvQ8 here", context: "" },
			ONE,
		);
		await response;
		assert.doesNotMatch(JSON.stringify(scoring.bodies), /Zq9fK2mTvvQ8/);
	});

	it("does not send a key for a provider the value forbids", async () => {
		const { response, scoring } = run(
			{ ...REQUEST, keys: { typesafe: "typesafe-key", openrouter: "o-key" } },
			ONE,
		);
		await response;
		assert.deepEqual(scoring.hosts, ["api.typesafe.ai"]);
	});
});

describe("the provider of a request", () => {
	const KEYS = {
		typesafe: "typesafe-test-key",
		openrouter: "openrouter-test-key",
	};
	// Answers each call by its host with the status the map names, else with a good reply.
	function recordingFetch(statuses: Readonly<Record<string, number>>) {
		const sent: { url: string; authorization: string | null }[] = [];
		const fetchFn: Fetch = async (url, init) => {
			sent.push({
				url,
				authorization: new Headers(init.headers).get("authorization"),
			});
			const status = statuses[new URL(url).host];
			return status === undefined
				? scoringReply(200, systemOneAnswer(1, 1))
				: scoringReply(status, {});
		};
		return { sent, fetchFn };
	}

	// A 401 falls back and is not retried, so a one-provider plan sends it once and a two-provider plan sends a second request.
	it("asks only OpenRouter, with its key, when the request names the openrouter gateway and holds both keys", async () => {
		const { sent, fetchFn } = recordingFetch({ "openrouter.ai": 401 });
		const time = createFakeClock();
		const response = await routeRequest(
			{ ...REQUEST, provider: "typesafe", gateway: "openrouter", keys: KEYS },
			{ fetchFn, clock: time.clock },
		);
		assert.deepEqual(sent, [
			{
				url: "https://openrouter.ai/api/v1/systemone",
				authorization: "Bearer openrouter-test-key",
			},
		]);
		assert.equal(response.outcome, "skip");
	});

	it("sends one request to the US-only TypeSafe address with the TypeSafe key under direct-us", async () => {
		const { sent, fetchFn } = recordingFetch({});
		await routeRequest(
			{ ...REQUEST, provider: "typesafe", gateway: "direct-us", keys: KEYS },
			{ fetchFn, clock: createFakeClock().clock },
		);
		assert.deepEqual(sent, [
			{
				url: "https://api.us.typesafe.ai/v1/systemone",
				authorization: "Bearer typesafe-test-key",
			},
		]);
	});

	it("sends one request to the US-only OpenRouter address with the OpenRouter key for google under openrouter-us", async () => {
		const { sent, fetchFn } = recordingFetch({});
		await routeRequest(
			{ ...REQUEST, provider: "google", gateway: "openrouter-us", keys: KEYS },
			{ fetchFn, clock: createFakeClock().clock },
		);
		assert.deepEqual(sent, [
			{
				url: "https://us.openrouter.ai/api/v1/decisions",
				authorization: "Bearer openrouter-test-key",
			},
		]);
	});
});

describe("the kept effort", () => {
	const L2 = [
		{ host: "api.typesafe.ai", reply: { levels: { tier: 2, work: 2 } } },
	] satisfies Step[];

	for (const keptEffort of [undefined, "Config", true, 1, null])
		it(`reads ${JSON.stringify(keptEffort)} as no kept effort`, async () => {
			const { response } = run({ ...REQUEST, keptEffort }, L2);
			assert.deepEqual(await response, {
				outcome: "route",
				slot: "large",
				effort: "high",
				line: "model-router L2 openai/large · high · p=0.90/0.90 · typesafe jev-1.14.0 · 812/9 tok",
			});
		});
});

describe("the slot and model each level takes", () => {
	const SUFFIX = " · typesafe jev-1.14.0 · 812/9 tok";
	const line = (tier: number, target: string, effort: string) =>
		`model-router L${tier} ${target} · ${effort} · p=0.90/0.90${SUFFIX}`;

	// Each level reads its own slot only, and a slot with no model still gets the ladder's effort.
	// The ladder's effort at work level 1 is high at level 0 and medium at the other levels.
	const ROWS: readonly [0 | 1 | 2, string, object, object][] = [
		[
			0,
			"the small model",
			{ small: "openai/small" },
			{
				outcome: "route",
				slot: "small",
				effort: "high",
				line: line(0, "openai/small", "high"),
			},
		],
		[
			0,
			"no model",
			{},
			{
				outcome: "route",
				slot: "small",
				effort: "high",
				line: line(0, "small model unset", "high"),
			},
		],
		[
			1,
			"the middle model",
			{ middle: "openai/middle" },
			{
				outcome: "route",
				slot: "middle",
				effort: "medium",
				line: line(1, "openai/middle", "medium"),
			},
		],
		[
			1,
			"the small and large models",
			{ small: "openai/small", large: "openai/large" },
			{
				outcome: "route",
				slot: "middle",
				effort: "medium",
				line: line(1, "middle model unset", "medium"),
			},
		],
		[
			2,
			"the large model",
			{ large: "openai/large" },
			{
				outcome: "route",
				slot: "large",
				effort: "medium",
				line: line(2, "openai/large", "medium"),
			},
		],
		[
			2,
			"no model",
			{},
			{
				outcome: "route",
				slot: "large",
				effort: "medium",
				line: line(2, "large model unset", "medium"),
			},
		],
	];

	for (const [tier, name, slotModels, expected] of ROWS)
		it(`level ${tier} with ${name} gives ${JSON.stringify(expected)}`, async () => {
			const steps = [
				{ host: "api.typesafe.ai", reply: { levels: { tier, work: 1 } } },
			] satisfies Step[];
			const { response, scoring } = run({ ...REQUEST, slotModels }, steps);
			assert.deepEqual(await response, expected);
			assert.deepEqual(scoring.hosts, ["api.typesafe.ai"]);
		});
});

describe("the slot models of a request", () => {
	const models = (raw: unknown) =>
		(readRequest(raw) ?? assert.fail()).slotModels;

	for (const [name, value] of [
		["blank", ""],
		["spaces", "   "],
		["null", null],
	] as const)
		it(`a model that is ${name} is undefined, in every slot`, () => {
			assert.deepEqual(
				models({ slotModels: { middle: value } }).middle,
				undefined,
			);
			assert.deepEqual(
				models({ slotModels: { small: value } }).small,
				undefined,
			);
			assert.deepEqual(
				models({ slotModels: { large: value } }).large,
				undefined,
			);
		});

	it("a missing middle model is undefined, and the others keep theirs, trimmed", () => {
		assert.deepEqual(models({ slotModels: { small: " a/s ", large: "a/l" } }), {
			small: "a/s",
			middle: undefined,
			large: "a/l",
		});
	});
});

describe("the models setting of a request", () => {
	const TYPESAFE = {
		host: "api.typesafe.ai",
		reply: { levels: { tier: 1, work: 1 } },
	} satisfies Step;
	const OPENAI = {
		host: "api.openai.com",
		reply: { body: withPredicates(OPENAI_REPLY) },
	} satisfies Step;
	const NAMES = "{typesafe:jev-preview, openai:gpt-7-sol}";

	// The model name the scoring call carried.
	async function sentModel(request: object, step: Step) {
		const { response, scoring } = run({ ...REQUEST, ...request }, [step]);
		assert.equal((await response).outcome, "route");
		const [body] = scoring.bodies as { model: string }[];
		return body?.model;
	}

	it("sends the model of the provider in force, whichever it switched from", async () => {
		const typesafe = { provider: "typesafe", models: NAMES };
		const openai = {
			provider: "openai",
			models: NAMES,
			keys: { openai: "openai-key" },
		};
		assert.equal(await sentModel(typesafe, TYPESAFE), "jev-preview");
		assert.equal(await sentModel(openai, OPENAI), "gpt-7-sol");
		assert.equal(await sentModel(typesafe, TYPESAFE), "jev-preview");
	});

	for (const [name, models] of [
		["blank", ""],
		["spaces", "   "],
		["null", null],
		["missing", undefined],
	] as const)
		it(`a models value that is ${name} sends the default model`, async () => {
			assert.equal(await sentModel({ models }, TYPESAFE), "jev-1.16.0");
		});

	for (const [name, models] of [
		["a dict", { typesafe: "jev-preview" }],
		["a text", "{typesafe:jev-preview}"],
	] as const)
		it(`${name} that names the provider's model sends it`, async () => {
			assert.equal(await sentModel({ models }, TYPESAFE), "jev-preview");
		});

	// The second column is the first line of the config tool's models lines: it names the failing part.
	const NOT_VALID: readonly [string, unknown, string][] = [
		[
			"an unknown provider",
			"{claude:x}",
			"models: {claude:x} (not valid: claude:x)",
		],
		[
			"an empty model",
			"{typesafe:}",
			"models: {typesafe:} (not valid: typesafe:)",
		],
		[
			"an entry with no colon",
			"{typesafe}",
			"models: {typesafe} (not valid: typesafe)",
		],
		[
			"a provider named twice",
			"{typesafe:a, typesafe:b}",
			"models: {typesafe:a, typesafe:b} (not valid: typesafe:b)",
		],
		[
			"a model with a slash",
			"{typesafe:a/b}",
			"models: {typesafe:a/b} (not valid: typesafe:a/b)",
		],
		[
			"a JSON value that is not a string",
			'{"typesafe": 3}',
			'models: {"typesafe": 3} (not valid: typesafe)',
		],
		[
			"a text of neither form",
			"{typesafe:a",
			"models: {typesafe:a (not valid: {typesafe:a)",
		],
		["a value that is not text or an object", 7, "models: 7 (not valid: 7)"],
	];

	for (const [name, models, shown] of NOT_VALID)
		it(`${name} skips with the setup line, and the report names the entry`, async () => {
			const { response, scoring } = run({ ...REQUEST, models }, ONE);
			assert.deepEqual(await response, {
				outcome: "skip",
				line: "model-router skipped, models not valid: run setup",
			});
			assert.deepEqual(scoring.hosts, []);
			const report = modelsReport({ command: "modelsLines", models });
			assert.equal(report.lines[0], shown);
			assert.equal(report.valid, false);
		});
});

describe("the models lines for the config tool", () => {
	const DEFAULTS = [
		"typesafe model: jev-1.16.0 (OpenRouter: typesafe/jev-1.16)",
		"openai model: gpt-6-luna (OpenRouter: openai/gpt-6-luna-decisions)",
		"google model: gemini-decision-1 (OpenRouter: google/gemini-decision-1)",
		"perplexity model: pplx-decider-latest (OpenRouter: perplexity/pplx-decider-v1.3:free)",
	];

	it("prints the models line and the model of each provider for a dict", () => {
		assert.deepEqual(
			modelsReport({
				command: "modelsLines",
				models: { typesafe: "jev-preview" },
			}),
			{
				lines: [
					'models: {"typesafe":"jev-preview"}',
					"typesafe model: jev-preview (OpenRouter: jev-preview)",
					DEFAULTS[1],
					DEFAULTS[2],
					DEFAULTS[3],
				],
				valid: true,
			},
		);
	});

	for (const models of [undefined, null, "", "   "])
		it(`prints unset and the default models for ${JSON.stringify(models)}`, () => {
			assert.deepEqual(modelsReport({ command: "modelsLines", models }), {
				lines: ["models: unset", ...DEFAULTS],
				valid: true,
			});
		});
});

describe("the keys of a request", () => {
	const keys = (raw: unknown) => (readRequest(raw) ?? assert.fail()).keys;

	it("drops a blank, spaces-only or null key and keeps the other provider's key", () => {
		for (const blank of ["", "   ", null]) {
			assert.deepEqual(
				keys({ keys: { typesafe: blank, openrouter: "or-test-key" } }),
				{ openrouter: "or-test-key" },
			);
			assert.deepEqual(
				keys({ keys: { typesafe: "ts-test-key", openrouter: blank } }),
				{ typesafe: "ts-test-key" },
			);
		}
	});

	it("trims the padding of a key", () => {
		assert.deepEqual(keys({ keys: { typesafe: "  ts-test-key  " } }), {
			typesafe: "ts-test-key",
		});
	});
});

describe("failures", () => {
	for (const raw of [undefined, null, 7, "text", []])
		it(`a request of ${JSON.stringify(raw)} gives the failed skip`, async () => {
			const { response, scoring } = run(raw, []);
			assert.deepEqual(await response, {
				outcome: "skip",
				line: "model-router skipped, failed",
			});
			assert.deepEqual(scoring.hosts, []);
		});

	it("gives the failed skip when reading the request throws", async () => {
		const hostile = {
			...REQUEST,
			get task(): string {
				throw new Error("hostile getter");
			},
		};
		const { response, scoring } = run(hostile, ONE);
		assert.deepEqual(await response, {
			outcome: "skip",
			line: "model-router skipped, failed",
		});
		assert.deepEqual(scoring.hosts, []);
	});

	for (const budgetMs of [0, -5, Number.NaN, Number.POSITIVE_INFINITY, "8000"])
		it(`a budget of ${String(budgetMs)} is a protocol fault with no request`, async () => {
			const { response, scoring } = run({ ...REQUEST, budgetMs }, ONE);
			assert.deepEqual(await response, FAILED_SKIP);
			assert.deepEqual(scoring.hosts, []);
		});

	it("a missing budget is a protocol fault with no request", async () => {
		const { budgetMs: _omitted, ...withoutBudget } = REQUEST;
		const { response, scoring } = run(withoutBudget, ONE);
		assert.deepEqual(await response, FAILED_SKIP);
		assert.deepEqual(scoring.hosts, []);
	});

	it("gives the failed skip, not a timeout, when scoring rejects", async () => {
		const deps = {
			clock: createFakeClock().clock,
			get fetchFn(): never {
				throw new Error("fetch unavailable");
			},
		};
		assert.deepEqual(await routeRequest(REQUEST, deps), FAILED_SKIP);
	});

	it("aborts the request in flight when the budget runs out", async () => {
		const time = createFakeClock();
		let sent: AbortSignal | null | undefined;
		const response = routeRequest(REQUEST, {
			fetchFn: (_url, init) => {
				sent = init?.signal;
				return new Promise<never>(() => {});
			},
			clock: time.clock,
		});
		await new Promise((resolve) => setImmediate(resolve));
		assert.equal(sent?.aborted, false);
		time.fire();
		assert.equal(sent?.aborted, true);
		assert.deepEqual(await response, {
			outcome: "skip",
			line: "model-router skipped, timeout",
		});
	});

	it("never lets a key reach the response", async () => {
		const { response } = run({ ...REQUEST, keys: { typesafe: "k-9f3" } }, [
			{ host: "api.typesafe.ai", reply: { status: 401 } },
		]);
		assert.doesNotMatch(JSON.stringify(await response), /k-9f3/);
	});
});

describe("the entry", () => {
	const entry = join(import.meta.dirname, "..", "..", "index.ts");
	const call = (input: string) =>
		spawnSync(process.execPath, [entry], { input, encoding: "utf8" });

	it("answers one JSON line and exits 0 for a request", () => {
		const result = call(JSON.stringify({ ...REQUEST, keys: {} }));
		assert.equal(result.status, 0);
		assert.equal(
			result.stdout,
			`${JSON.stringify({ outcome: "skip", line: "model-router skipped, key unset" })}\n`,
		);
	});

	it("answers the models lines as one JSON line for a models command", () => {
		const result = call(
			JSON.stringify({
				command: "modelsLines",
				models: "{typesafe:jev-preview}",
			}),
		);
		assert.equal(result.status, 0);
		assert.deepEqual(JSON.parse(result.stdout), {
			lines: [
				"models: {typesafe:jev-preview}",
				"typesafe model: jev-preview (OpenRouter: jev-preview)",
				"openai model: gpt-6-luna (OpenRouter: openai/gpt-6-luna-decisions)",
				"google model: gemini-decision-1 (OpenRouter: google/gemini-decision-1)",
				"perplexity model: pplx-decider-latest (OpenRouter: perplexity/pplx-decider-v1.3:free)",
			],
			valid: true,
		});
	});

	it("answers the verdict false for a models value that is not valid", () => {
		const result = call(
			JSON.stringify({ command: "modelsLines", models: "{typesafe:a/b}" }),
		);
		assert.equal(JSON.parse(result.stdout).valid, false);
	});

	for (const input of ["", "not json", "[1"])
		it(`answers the failed skip and exits 0 for ${JSON.stringify(input)}`, () => {
			const result = call(input);
			assert.equal(result.status, 0);
			assert.equal(
				result.stdout,
				`${JSON.stringify({ outcome: "skip", line: "model-router skipped, failed" })}\n`,
			);
		});
});
