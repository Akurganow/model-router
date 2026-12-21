import type { On } from "claude-code";
import { type Engine, expect, test } from "claude-code/testing";
import {
	ANSWER,
	callOnce,
	type Harness,
	harness,
	KEYED,
	offerAll,
	PROMPT,
	retried,
	runAgent,
} from "./harness.ts";

test(
	"an HTTP error passes through after the transport retries and names the status",
	KEYED,
	async ($, on) => {
		const h = await retried($, on, { text: "overloaded", status: 529 });
		expect(h.fetched).toBe(3);
		expect(h.received.model).toBeUndefined();
		expect(h.logs).toEqual(["skipped, HTTP 529"]);
	},
);

test(
	"a failing network passes through after the transport retries",
	KEYED,
	async ($, on) => {
		const h = await retried($, on, { offline: true });
		expect(h.fetched).toBe(3);
		expect(h.logs).toEqual(["skipped, network error"]);
	},
);

test("a malformed answer passes through", KEYED, async ($, on) => {
	const { h } = await callOnce($, on, {}, { text: "not json" });
	expect(h.received.model).toBeUndefined();
	expect(h.logs).toEqual(["skipped, bad reply"]);
});

// The routing limit is 10 s: the log is still empty 1 ms before it.
const runPastLimit = async ($: Engine, h: Harness) => {
	await offerAll($);
	const pending = runAgent($, h);
	await h.clock.advance(9999);
	expect(h.logs).toEqual([]);
	await h.clock.advance(1);
	await pending;
};

test("a slow Jev passes through after the timeout", KEYED, async ($, on) => {
	const h = harness(on, { text: ANSWER([1, 0, 0]), delayMs: 60000 });
	await runPastLimit($, h);
	expect(h.received.model).toBeUndefined();
	expect(h.logs).toEqual(["skipped, timeout"]);
	await h.clock.advance(60000);
	expect(h.fetched).toBe(1);
});

// A hook above that settles first abandons the dispatch, as the user's interrupt does.
const interrupter = {
	name: "interrupter",
	tier: "prepend" as const,
	register(on: On) {
		on("agent.spawn", async ($, e, next) => {
			next(e).catch(() => undefined);
			await $.clock.sleep(100);
			return { deny: "interrupted" };
		});
	},
};

test(
	"an abandoned spawn ends the Jev wait at once and passes through",
	{ ...KEYED, plugins: [interrupter] },
	async ($, on) => {
		const h = harness(on, { text: ANSWER([1, 0, 0]), delayMs: 60000 });
		await offerAll($);
		const pending = runAgent($, h);
		await h.clock.advance(100);
		expect(await pending).toEqual({ deny: "interrupted" });
		expect(h.logs).toEqual(["skipped, cancelled"]);
		expect(h.received.model).toBeUndefined();
		expect(h.received.prompt).toBe(PROMPT);
	},
);

test("a denied call says so and returns the denial", KEYED, async ($, on) => {
	const { h, outcome } = await callOnce($, on, {}, { spawnDeny: "no" });
	expect(outcome.deny).toBe("no");
	expect(h.logs).toEqual([
		"L0 haiku · high · p=0.90/0.60 · typesafe jev-1.14.0 · 1/1 tok",
		"denied",
	]);
});

test(
	"a rejected key names the status and logs neither the body nor the task",
	KEYED,
	async ($, on) => {
		const secret = ["sk", "live-0123456789abcdef"].join("-");
		const body = JSON.stringify({
			error: `bad key ${secret} for task: ${PROMPT}`,
		});
		const { h } = await callOnce($, on, {}, { status: 401, text: body });
		expect(h.fetched).toBe(1);
		expect(h.received.model).toBeUndefined();
		expect(h.logs).toEqual(["skipped, HTTP 401"]);
		expect(h.debug.join("")).not.toContain(secret);
	},
);

test("a hook failure lets the call run unchanged", KEYED, async ($, on) => {
	const { h, outcome } = await callOnce($, on, { prompt: 42 });
	expect(h.calls).toBe(1);
	expect(h.received.model).toBeUndefined();
	expect(h.received.prompt).toBe(42);
	expect(outcome.result).toBe("ok");
});

// TypeSafe answers 503 at once and falls back; OpenRouter does not answer for a minute.
const BOTH_KEYS = {
	api_key: "typesafe-key",
	openrouter_api_key: "openrouter-key",
	gateway: "auto",
};
const SLOW_FALLBACK = {
	replies: [{ status: 503, text: "down" }, { delayMs: 60000 }],
};

test(
	"the limit after a fallback names both providers",
	{ options: BOTH_KEYS },
	async ($, on) => {
		const h = harness(on, SLOW_FALLBACK);
		await runPastLimit($, h);
		expect(h.fetched).toBe(2);
		expect(h.received.model).toBeUndefined();
		expect(h.logs).toEqual(["skipped, typesafe HTTP 503, openrouter timeout"]);
	},
);

test(
	"an abandoned spawn after a fallback names both providers",
	{ options: BOTH_KEYS, plugins: [interrupter] },
	async ($, on) => {
		const h = harness(on, SLOW_FALLBACK);
		await offerAll($);
		const pending = runAgent($, h);
		await h.clock.advance(100);
		expect(await pending).toEqual({ deny: "interrupted" });
		expect(h.fetched).toBe(2);
		expect(h.received.model).toBeUndefined();
		expect(h.logs).toEqual([
			"skipped, typesafe HTTP 503, openrouter cancelled",
		]);
	},
);
