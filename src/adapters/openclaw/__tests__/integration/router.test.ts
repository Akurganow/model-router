import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	createFakeApi,
	createScoringFetch,
	type Levels,
	traced,
	tracedEnv,
} from "#adapters/openclaw/__tests__/support/fakes.ts";
import {
	CONTEXT,
	DEADLINE_MS,
	field,
	lines,
	REQUESTER,
	SUFFIX,
	setup,
	TASK,
} from "#adapters/openclaw/__tests__/support/handler-fakes.ts";
import { createBeforeToolCall, SPAWN_TOOL } from "#adapters/openclaw/router.ts";
import { PLUGIN_ID } from "#adapters/openclaw/settings.ts";
import type { BeforeToolCallResult } from "#adapters/openclaw/types.ts";
import { scoringReply } from "#core/__tests__/support/replies.ts";
import { DEFAULT_ROLE, prepareBrief, roleText } from "#core/brief/brief.ts";
import { LINE_PREFIX, skippedLine } from "#core/output/line.ts";
import {
	KEY_UNSET,
	outsideCoreScope,
	setsOwnModel,
	UNREADABLE,
} from "#core/output/reasons.ts";
import type { Fetch } from "#core/scoring/transport/send.ts";
import { createFakeClock } from "#utils/__tests__/support/fake-clock.ts";

// The `DECISION_LINE` pattern of scripts/evals/claude.ts, which the evals read the decision line with.
const DECISION_LINE =
	/^(?:model-router )?L(?<tier>[012]) (?<target>\S+) · (?<effort>caller effort|[^\s·]+) · p=\d+(?:\.\d+)?\/\d+(?:\.\d+)?/;

describe("provider", () => {
	it("asks the provider the setting names", async () => {
		const s = setup({
			settings: { gateway: "openrouter", openrouter_api_key: "or-key" },
		});
		await s.call();
		assert.deepEqual(
			s.scoring.requests.map(({ url }) => new URL(url).host),
			["openrouter.ai"],
		);
	});

	// The first of two attempts is sent once, so a 503 falls back at once with no wait.
	const fallbackHosts = async (gateway: string, failing: string) => {
		const s = setup({
			settings: {
				gateway,
				api_key: "typesafe-test-key",
				openrouter_api_key: "openrouter-test-key",
			},
		});
		const hosts: string[] = [];
		const fetchFn: Fetch = (url, init) => {
			const { host } = new URL(url);
			hosts.push(host);
			return host === failing
				? Promise.resolve(scoringReply(503, {}))
				: s.scoring.fetch(url, init);
		};
		const handler = createBeforeToolCall(s.api, DEADLINE_MS, {
			fetchFn,
			clock: s.time.clock,
			env: {},
		});
		const result = await handler(
			{ toolName: SPAWN_TOOL, params: { task: TASK } },
			CONTEXT,
		);
		assert.ok(result);
		return hosts;
	};

	// One handler over the plugin config `settings`, with a trace of each key field and variable read.
	const usGateway = async (settings: Record<string, unknown>) => {
		const trace: string[] = [];
		const fake = createFakeApi({
			pluginConfig: Object.assign(
				traced(trace, {
					typesafe: "typesafe-test-key",
					openrouter: "openrouter-test-key",
					google: "google-test-key",
				}),
				settings,
			),
		});
		const scoring = createScoringFetch();
		const sent: { url: string; authorization: string | null }[] = [];
		const handler = createBeforeToolCall(fake.api, DEADLINE_MS, {
			fetchFn: (url, init) => {
				sent.push({
					url,
					authorization: new Headers(init.headers).get("authorization"),
				});
				return scoring.fetch(url, init);
			},
			clock: createFakeClock().clock,
			env: tracedEnv(trace, { GEMINI_API_KEY: "google-env-key" }),
		});
		await handler({ toolName: SPAWN_TOOL, params: { task: TASK } }, CONTEXT);
		return { sent, trace, logs: fake.logs.map(({ message }) => message) };
	};

	it("sends one request to the US-only TypeSafe address with the TypeSafe key, under direct-us", async () => {
		const { sent } = await usGateway({
			provider: "typesafe",
			gateway: "direct-us",
		});
		assert.deepEqual(sent, [
			{
				url: "https://api.us.typesafe.ai/v1/systemone",
				authorization: "Bearer typesafe-test-key",
			},
		]);
	});

	it("skips google under direct-us, looks up no key and sends no request", async () => {
		const { sent, trace, logs } = await usGateway({
			provider: "google",
			gateway: "direct-us",
		});
		assert.deepEqual(sent, []);
		assert.deepEqual(trace, []);
		assert.deepEqual(logs, [
			`${LINE_PREFIX}skipped, no US-only address for google: run setup`,
		]);
	});

	it("sends one request to the US-only OpenRouter address with the OpenRouter key for google, under openrouter-us", async () => {
		const { sent } = await usGateway({
			provider: "google",
			gateway: "openrouter-us",
		});
		assert.deepEqual(sent, [
			{
				url: "https://us.openrouter.ai/api/v1/decisions",
				authorization: "Bearer openrouter-test-key",
			},
		]);
	});

	it("asks TypeSafe, then OpenRouter when TypeSafe fails, under auto", async () => {
		assert.deepEqual(await fallbackHosts("auto", "api.typesafe.ai"), [
			"api.typesafe.ai",
			"openrouter.ai",
		]);
	});

	it("asks OpenRouter, then TypeSafe when OpenRouter fails, under openrouter-first", async () => {
		assert.deepEqual(await fallbackHosts("openrouter-first", "openrouter.ai"), [
			"openrouter.ai",
			"api.typesafe.ai",
		]);
	});
});

describe("levels and efforts", () => {
	const cases: [Levels, BeforeToolCallResult | undefined, string][] = [
		[
			{ tier: 0, work: 0 },
			{ params: { model: "openai/small", thinking: "medium" } },
			"model-router L0 openai/small · medium · p=0.90/0.90",
		],
		[
			{ tier: 0, work: 2 },
			{ params: { model: "openai/small", thinking: "xhigh" } },
			"model-router L0 openai/small · xhigh · p=0.90/0.90",
		],
		[
			{ tier: 1, work: 0 },
			{ params: { thinking: "low" } },
			"model-router L1 middle model unset · low · p=0.90/0.90",
		],
		[
			{ tier: 1, work: 1 },
			{ params: { thinking: "medium" } },
			"model-router L1 middle model unset · medium · p=0.90/0.90",
		],
		[
			{ tier: 2, work: 1 },
			{ params: { model: "openai/large", thinking: "medium" } },
			"model-router L2 openai/large · medium · p=0.90/0.90",
		],
		[
			{ tier: 2, work: 2 },
			{ params: { model: "openai/large", thinking: "high" } },
			"model-router L2 openai/large · high · p=0.90/0.90",
		],
	];
	for (const [levels, expected, line] of cases)
		it(`tier ${levels.tier} work ${levels.work} returns ${JSON.stringify(expected)}`, async () => {
			const s = setup({ levels });
			assert.deepEqual(await s.call(), expected);
			assert.deepEqual(lines(s), [line + SUFFIX]);
		});

	it("sets only efforts of the documented ladder", async () => {
		const seen = new Set<unknown>();
		for (const tier of [0, 1, 2])
			for (const work of [0, 1, 2]) {
				const result = await setup({ levels: { tier, work } }).call();
				seen.add(field(result?.params, "thinking"));
			}
		assert.deepEqual([...seen].sort(), ["high", "low", "medium", "xhigh"]);
	});

	it("never returns anything but params", async () => {
		for (const tier of [0, 1, 2]) {
			const result = await setup({ levels: { tier, work: 1 } }).call();
			assert.deepEqual(Object.keys(result ?? {}), ["params"]);
		}
	});

	it("writes routed lines of levels 0 and 2 that the eval pattern reads", async () => {
		for (const tier of [0, 2]) {
			const s = setup({ levels: { tier, work: 1 } });
			await s.call();
			const match = DECISION_LINE.exec(lines(s)[0] ?? "");
			assert.equal(field(match?.groups, "tier"), String(tier));
			assert.equal(
				field(match?.groups, "target"),
				tier === 0 ? "openai/small" : "openai/large",
			);
			assert.equal(
				field(match?.groups, "effort"),
				tier === 0 ? "high" : "medium",
			);
		}
	});

	it("trims the assigned model string", async () => {
		const s = setup({
			levels: { tier: 0, work: 1 },
			settings: { small_model: "  openai/small  " },
		});
		assert.equal(field((await s.call())?.params, "model"), "openai/small");
	});
});

describe("the slot and model each level takes", () => {
	type Models = { small?: string; middle?: string; large?: string };
	// The effort is the ladder's for the work level 1.
	type Row = {
		readonly tier: 0 | 1 | 2;
		readonly set: Models;
		readonly result: BeforeToolCallResult;
		readonly line: string;
	};
	const routedLog = (target: string, effort: string, tier: number) =>
		`${LINE_PREFIX}L${tier} ${target} · ${effort} · p=0.90/0.90${SUFFIX}`;

	const ROWS: readonly Row[] = [
		{
			tier: 0,
			set: { small: "openai/small", large: "openai/large" },
			result: { params: { model: "openai/small", thinking: "high" } },
			line: routedLog("openai/small", "high", 0),
		},
		{
			tier: 0,
			set: { small: "openai/small" },
			result: { params: { model: "openai/small", thinking: "high" } },
			line: routedLog("openai/small", "high", 0),
		},
		{
			tier: 1,
			set: { small: "openai/small", middle: "openai/middle" },
			result: { params: { model: "openai/middle", thinking: "medium" } },
			line: routedLog("openai/middle", "medium", 1),
		},
		{
			tier: 1,
			set: { middle: "openai/middle" },
			result: { params: { model: "openai/middle", thinking: "medium" } },
			line: routedLog("openai/middle", "medium", 1),
		},
		{
			tier: 2,
			set: { large: "openai/large" },
			result: { params: { model: "openai/large", thinking: "medium" } },
			line: routedLog("openai/large", "medium", 2),
		},
	];

	const settings = ({ small = "", middle = "", large = "" }: Models) => ({
		small_model: small,
		middle_model: middle,
		large_model: large,
	});
	const name = (set: Models) =>
		[set.small && "small", set.middle && "middle", set.large && "large"]
			.filter(Boolean)
			.join(" and ") || "no";

	for (const { tier, set, result, line } of ROWS)
		it(`level ${tier} with ${name(set)} model set returns ${JSON.stringify(result)}`, async () => {
			const s = setup({
				levels: { tier, work: 1 },
				settings: settings(set),
			});
			assert.deepEqual(await s.call(), result);
			assert.deepEqual(lines(s), [line]);
		});

	const UNSET_ROWS: readonly [0 | 1 | 2, string, string][] = [
		[0, "high", "small"],
		[1, "medium", "middle"],
		[2, "medium", "large"],
	];
	for (const [tier, effort, slot] of UNSET_ROWS) {
		it(`level ${tier} with the ${slot} model unset keeps the spawn's model and sets the effort`, async () => {
			const s = setup({
				levels: { tier, work: 1 },
				settings: {
					...settings({ small: "x/s", middle: "x/m", large: "x/l" }),
					[`${slot}_model`]: "",
				},
			});
			assert.deepEqual(await s.call(), { params: { thinking: effort } });
			assert.deepEqual(lines(s), [
				`${LINE_PREFIX}L${tier} ${slot} model unset · ${effort} · p=0.90/0.90${SUFFIX}`,
			]);
		});
	}

	for (const tier of [0, 1, 2] as const)
		it(`level ${tier} with a key and no model at all is scored and gets the effort`, async () => {
			const s = setup({
				levels: { tier, work: 1 },
				settings: settings({}),
			});
			const effort = tier === 0 ? "high" : "medium";
			const slot = ["small", "middle", "large"][tier];
			assert.deepEqual(await s.call(), { params: { thinking: effort } });
			assert.equal(s.scoring.requests.length, 1);
			assert.deepEqual(lines(s), [
				`${LINE_PREFIX}L${tier} ${slot} model unset · ${effort} · p=0.90/0.90${SUFFIX}`,
			]);
		});
});

describe("kept effort", () => {
	it("keeps the caller's thinking and routes the model", async () => {
		const s = setup({ levels: { tier: 0, work: 1 } });
		assert.deepEqual(await s.call({ thinking: "low" }), {
			params: { model: "openai/small" },
		});
		assert.deepEqual(lines(s), [
			`model-router L0 openai/small · caller effort · p=0.90/0.90${SUFFIX}`,
		]);
	});

	it("keeps a configured global effort", async () => {
		const s = setup({
			levels: { tier: 2, work: 1 },
			config: { agents: { defaults: { subagents: { thinking: "low" } } } },
		});
		assert.deepEqual(await s.call(), { params: { model: "openai/large" } });
		assert.match(lines(s)[0] ?? "", /L2 openai\/large · config effort · /);
	});

	it("at level 1 with a kept effort returns nothing and logs the line", async () => {
		const s = setup({ levels: { tier: 1, work: 1 } });
		assert.equal(await s.call({ thinking: "high" }), undefined);
		assert.deepEqual(lines(s), [
			`model-router L1 middle model unset · caller effort · p=0.90/0.90${SUFFIX}`,
		]);
	});
});

describe("what Jev is asked", () => {
	const bodyOf = (s: ReturnType<typeof setup>) =>
		s.scoring.requests[0]?.body as { state: unknown; questions: object };
	const stateOf = (s: ReturnType<typeof setup>) => bodyOf(s).state;

	it("sends one request holding the role, an empty description and the prepared task", async () => {
		const s = setup();
		await s.call();
		assert.equal(s.scoring.requests.length, 1);
		assert.deepEqual(stateOf(s), {
			role: DEFAULT_ROLE,
			description: "",
			task: prepareBrief(TASK),
		});
		assert.deepEqual(Object.keys(bodyOf(s).questions), [
			"tier",
			"work",
			"judgment",
			"visible",
		]);
	});

	it("describes the spawn by its label, else its task name", async () => {
		const labelled = setup();
		await labelled.call({ label: "docs", taskName: "write" });
		assert.equal(
			(stateOf(labelled) as { description: string }).description,
			"docs",
		);
		const named = setup();
		await named.call({ label: 3, taskName: "write" });
		assert.equal(
			(stateOf(named) as { description: string }).description,
			"write",
		);
	});

	// The key is joined at run time, so the owner-setup scan reads no key here.
	it("masks the label and the task name like the task text", async () => {
		const key = ["sk", "a1B2c3D4e5F6g7H8"].join("-");
		const labelled = setup();
		await labelled.call({ label: `docs ${key}`, taskName: "write" });
		assert.equal(
			(stateOf(labelled) as { description: string }).description,
			"docs ***",
		);
		const named = setup();
		await named.call({ taskName: `write ${key}` });
		assert.equal(
			(stateOf(named) as { description: string }).description,
			"write ***",
		);
	});

	it("sends the requester's description as the role of the requesting agent itself", async () => {
		const s = setup({
			config: {
				agents: { entries: { [REQUESTER]: { description: "Plans releases" } } },
			},
		});
		await s.call();
		assert.equal(
			(stateOf(s) as { role: string }).role,
			roleText("Plans releases"),
		);
	});

	it("scores another agent under extended with that agent's description", async () => {
		const s = setup({
			levels: { tier: 0, work: 1 },
			settings: { scope: "extended" },
			config: {
				agents: { entries: { writer: { description: "Writes docs" } } },
			},
		});
		const result = await s.call({ agentId: "writer" });
		assert.equal(field(result?.params, "model"), "openai/small");
		assert.equal(
			(stateOf(s) as { role: string }).role,
			roleText("Writes docs"),
		);
	});

	it("reads the live config on each spawn, so a command's write takes effect", async () => {
		const s = setup({ levels: { tier: 0, work: 1 } });
		s.runtime.answers.config = {
			plugins: {
				entries: { [PLUGIN_ID]: { config: { small_model: "x/new" } } },
			},
		};
		assert.equal(field((await s.call())?.params, "model"), "x/new");
	});
});

// The gate tests check each reason. These tests check that the router reaches the gate and logs its reason.
const skippedLog = (reason: string) => [LINE_PREFIX + skippedLine(reason)];

describe("gates and skips", () => {
	it("passes a spawn silently: no request, no line", async () => {
		const s = setup();
		assert.equal(await s.call({ model: "openai/own" }), undefined);
		assert.equal(s.scoring.requests.length, 0);
		assert.deepEqual(lines(s), []);
	});

	it("ignores another tool", async () => {
		const s = setup();
		const result = await s.handler(
			{ toolName: "exec", params: { task: TASK } },
			CONTEXT,
		);
		assert.equal(result, undefined);
		assert.equal(s.scoring.requests.length, 0);
	});

	it("skips with no key", async () => {
		const s = setup({ settings: { api_key: "" } });
		assert.equal(await s.call(), undefined);
		assert.deepEqual(lines(s), [`model-router skipped, ${KEY_UNSET}`]);
		assert.equal(s.scoring.requests.length, 0);
	});

	it("reads a key from the environment", async () => {
		const s = setup({
			settings: { api_key: "" },
			env: { TYPESAFE_API_KEY: "from-env" },
		});
		assert.ok(await s.call());
	});

	it("skips another agent with no key before the scope, so the key is the reason", async () => {
		const s = setup({ settings: { api_key: "" } });
		assert.equal(await s.call({ agentId: "writer" }), undefined);
		assert.deepEqual(lines(s), skippedLog(KEY_UNSET));
		assert.equal(s.scoring.requests.length, 0);
	});

	it("skips another agent under core", async () => {
		const s = setup();
		assert.equal(await s.call({ agentId: "writer" }), undefined);
		assert.deepEqual(lines(s), skippedLog(outsideCoreScope("writer")));
	});

	it("skips a spawn that names its agent as agent_id, as the tool reads it", async () => {
		const s = setup({
			settings: { scope: "extended" },
			config: { agents: { entries: { worker: { model: "own/model" } } } },
		});
		assert.equal(await s.call({ agent_id: "worker" }), undefined);
		assert.deepEqual(lines(s), skippedLog(setsOwnModel("worker")));
		assert.equal(s.scoring.requests.length, 0);
	});

	it("skips a spawn naming an agent when the context has no requester", async () => {
		const s = setup();
		assert.equal(
			await s.call({ agentId: REQUESTER }, { toolName: SPAWN_TOOL }),
			undefined,
		);
		assert.deepEqual(lines(s), skippedLog(outsideCoreScope(REQUESTER)));
	});

	it("skips when the configured subagent model is set", async () => {
		const s = setup({
			config: { agents: { defaults: { subagents: { model: "x/y" } } } },
		});
		assert.equal(await s.call(), undefined);
		assert.deepEqual(lines(s), skippedLog("subagent model set"));
	});

	it("skips and logs the category when Jev fails", async () => {
		const s = setup();
		s.scoring.mode.current = { status: 401 };
		assert.equal(await s.call(), undefined);
		assert.deepEqual(lines(s), skippedLog("HTTP 401"));
	});

	it("skips when the live config cannot be read", async () => {
		const s = setup();
		s.runtime.throwOn.add("config");
		assert.equal(await s.call(), undefined);
		assert.deepEqual(lines(s), skippedLog(UNREADABLE));
	});
});
