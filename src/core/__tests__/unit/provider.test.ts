/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	type Choice,
	collectKeys,
	collectKeysSync,
	FIRST_ATTEMPT_TIMEOUT_MS,
	GATEWAYS,
	type Gateway,
	narrowsGateway,
	type Provider,
	plan,
} from "#core/providers/provider.ts";

const T = {
	provider: "typesafe",
	path: "direct",
	holder: "typesafe",
	key: "ts-key",
};
const O = {
	provider: "typesafe",
	path: "openrouter",
	holder: "openrouter",
	key: "or-key",
};
const A = {
	provider: "openai",
	path: "direct",
	holder: "openai",
	key: "oa-key",
};
const AO = {
	provider: "openai",
	path: "openrouter",
	holder: "openrouter",
	key: "or-key",
};
const TU = { ...T, path: "direct-us" };
const OU = { ...O, path: "openrouter-us" };
const FIRST = { timeout: 5000, retries: 0 };

const NONE = {};
const TS = { typesafe: "ts-key" };
const OR = { openrouter: "or-key" };
const BOTH = { typesafe: "ts-key", openrouter: "or-key" };
const via = (gateway: Gateway, provider: Provider = "typesafe"): Choice => ({
	provider,
	gateway,
});

test("exports six gateway values and a 5000 ms first attempt", () => {
	assert.deepEqual(GATEWAYS, [
		"direct",
		"auto",
		"openrouter-first",
		"openrouter",
		"direct-us",
		"openrouter-us",
	]);
	assert.equal(FIRST_ATTEMPT_TIMEOUT_MS, 5000);
});

test("plan orders the attempts for each gateway and set of keys", () => {
	const table: [Gateway, Record<string, unknown[]>][] = [
		["auto", { NONE: [], TS: [T], OR: [O], BOTH: [{ ...T, ...FIRST }, O] }],
		[
			"openrouter-first",
			{ NONE: [], TS: [T], OR: [O], BOTH: [{ ...O, ...FIRST }, T] },
		],
		["direct", { NONE: [], TS: [T], OR: [], BOTH: [T] }],
		["openrouter", { NONE: [], TS: [], OR: [O], BOTH: [O] }],
		["direct-us", { NONE: [], TS: [TU], OR: [], BOTH: [TU] }],
		["openrouter-us", { NONE: [], TS: [], OR: [OU], BOTH: [OU] }],
	];
	const keys = { NONE, TS, OR, BOTH };
	for (const [gateway, expected] of table)
		for (const [name, present] of Object.entries(keys))
			assert.deepEqual(
				plan(via(gateway), present),
				expected[name],
				`${gateway} with ${name}`,
			);
});

test("plan puts the provider's own key on the direct path, and a typesafe key plans nothing for it", () => {
	assert.deepEqual(
		plan(via("auto", "openai"), { openai: "oa-key", openrouter: "or-key" }),
		[{ ...A, ...FIRST }, AO],
	);
	assert.deepEqual(plan(via("auto", "openai"), { typesafe: "ts-key" }), []);
});

test("plan attempts only the providers whose key is set", () => {
	assert.deepEqual(plan(via("auto"), { typesafe: "", openrouter: "or-key" }), [
		O,
	]);
});

const LOOKED_UP = {
	typesafe: "ts-key",
	openai: "oa-key",
	google: "g-key",
	perplexity: "pp-key",
	openrouter: "or-key",
};

const recording = (asked: string[]) => (holder: keyof typeof LOOKED_UP) => {
	asked.push(holder);
	return LOOKED_UP[holder];
};

test("collectKeys awaits each lookup before it starts the next", async () => {
	const trace: string[] = [];
	const keys = await collectKeys(via("openrouter-first"), async (holder) => {
		trace.push(`start ${holder}`);
		await new Promise((resolve) => setTimeout(resolve, 5));
		trace.push(`end ${holder}`);
		return holder === "typesafe" ? undefined : LOOKED_UP[holder];
	});
	assert.deepEqual(keys, { openrouter: "or-key" });
	assert.deepEqual(trace, [
		"start openrouter",
		"end openrouter",
		"start typesafe",
		"end typesafe",
	]);
});

test("collectKeys never looks up a provider the value leaves out", async () => {
	const asked: string[] = [];
	const lookup = recording(asked);
	const keys = await collectKeys(via("direct"), async (h) => lookup(h));
	assert.deepEqual(keys, { typesafe: "ts-key" });
	assert.deepEqual(asked, ["typesafe"]);
});

test("collectKeys stops at a rejection and passes it through", async () => {
	const asked: string[] = [];
	await assert.rejects(
		collectKeys(via("auto"), async (holder) => {
			asked.push(holder);
			throw new Error("lookup failed");
		}),
		/lookup failed/,
	);
	assert.deepEqual(asked, ["typesafe"]);
});

test("collectKeys keeps an empty key", async () => {
	const keys = await collectKeys(via("direct"), async () => "");
	assert.deepEqual(keys, { typesafe: "" });
});

test("collectKeysSync looks up the allowed providers in order and leaves out an undefined", () => {
	const trace: string[] = [];
	const keys = collectKeysSync(via("openrouter-first"), (holder) => {
		trace.push(holder);
		return holder === "typesafe" ? undefined : LOOKED_UP[holder];
	});
	assert.deepEqual(keys, { openrouter: "or-key" });
	assert.deepEqual(trace, ["openrouter", "typesafe"]);
});

test("collectKeysSync looks up only the holders of each gateway, in order", () => {
	const looked = (
		gateway: Gateway,
		provider: Provider = "typesafe",
	): string[] => {
		const trace: string[] = [];
		collectKeysSync(via(gateway, provider), (holder) => {
			trace.push(holder);
			return LOOKED_UP[holder];
		});
		return trace;
	};
	assert.deepEqual(looked("direct"), ["typesafe"]);
	assert.deepEqual(looked("auto"), ["typesafe", "openrouter"]);
	assert.deepEqual(looked("openrouter-first"), ["openrouter", "typesafe"]);
	assert.deepEqual(looked("openrouter"), ["openrouter"]);
	assert.deepEqual(looked("auto", "openai"), ["openai", "openrouter"]);
	assert.deepEqual(looked("direct-us"), ["typesafe"]);
	assert.deepEqual(looked("direct-us", "openai"), ["openai"]);
	assert.deepEqual(looked("openrouter-us"), ["openrouter"]);
	assert.deepEqual(looked("openrouter-us", "google"), ["openrouter"]);
});

test("collectKeysSync never looks up a provider the value leaves out", () => {
	const asked: string[] = [];
	const keys = collectKeysSync(via("direct"), recording(asked));
	assert.deepEqual(keys, { typesafe: "ts-key" });
	assert.deepEqual(asked, ["typesafe"]);
});

test("collectKeysSync stops at a throw and passes it through", () => {
	const asked: string[] = [];
	assert.throws(
		() =>
			collectKeysSync(via("auto"), (holder) => {
				asked.push(holder);
				throw new Error("lookup failed");
			}),
		/lookup failed/,
	);
	assert.deepEqual(asked, ["typesafe"]);
});

test("collectKeysSync keeps an empty key", () => {
	const keys = collectKeysSync(via("direct"), () => "");
	assert.deepEqual(keys, { typesafe: "" });
});

test("narrowsGateway is true only when the narrowed value drops a path and adds none", () => {
	const rows: [Gateway, Gateway, boolean][] = [
		["direct", "auto", true],
		["openrouter", "openrouter-first", true],
		["openrouter-first", "auto", false],
		["openrouter", "direct", false],
		["auto", "direct", false],
		["auto", "auto", false],
	];
	for (const [narrowed, wider, expected] of rows) {
		assert.equal(
			narrowsGateway(narrowed, wider),
			expected,
			`${wider} to ${narrowed}`,
		);
	}
});

test("a US-only value narrows no value, and no value narrows it", () => {
	const all: Gateway[] = [
		"direct",
		"auto",
		"openrouter-first",
		"openrouter",
		"direct-us",
		"openrouter-us",
	];
	const usOnly: Gateway[] = ["direct-us", "openrouter-us"];
	for (const us of usOnly)
		for (const other of all) {
			assert.equal(narrowsGateway(us, other), false, `${other} to ${us}`);
			assert.equal(narrowsGateway(other, us), false, `${us} to ${other}`);
		}
});

test("plan puts the provider's own key on its US path and OpenRouter's key on OpenRouter's US path", () => {
	const keys = { openai: "oa-key", openrouter: "or-key", typesafe: "ts-key" };
	assert.deepEqual(plan(via("direct-us", "openai"), keys), [
		{ ...A, path: "direct-us" },
	]);
	assert.deepEqual(plan(via("openrouter-us", "openai"), keys), [
		{ ...AO, path: "openrouter-us" },
	]);
	assert.deepEqual(plan(via("direct-us", "openai"), { openrouter: "k" }), []);
	assert.deepEqual(plan(via("openrouter-us", "openai"), { openai: "k" }), []);
});

test("plan sets the model of the choice's provider on every attempt, on both paths", () => {
	const choice: Choice = {
		provider: "openai",
		gateway: "auto",
		models: { openai: "gpt-7-sol", google: "gemini-decision-2" },
	};
	assert.deepEqual(plan(choice, { openai: "oa-key", openrouter: "or-key" }), [
		{ ...A, ...FIRST, storedModel: "gpt-7-sol" },
		{ ...AO, storedModel: "gpt-7-sol" },
	]);
});

test("plan leaves the model unset when the choice names none for its provider", () => {
	const base: Choice = { provider: "openai", gateway: "direct" };
	for (const choice of [
		base,
		{ ...base, models: {} },
		{ ...base, models: { typesafe: "jev-preview" } },
	]) {
		const attempts = plan(choice, { openai: "oa-key" });
		assert.deepEqual(attempts, [A]);
		assert.equal("model" in (attempts[0] ?? {}), false);
	}
});
