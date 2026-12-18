import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import {
	ENDPOINT,
	KEY,
	lockfileWith,
	OR_ENDPOINT,
	OR_KEY,
	scoringReply,
	setEnv,
	systemOneAnswer,
	useWorld,
} from "#adapters/omp/__tests__/support/fakes.ts";
import { createExtension } from "#adapters/omp/router.ts";
import { QUESTIONS } from "#core/__tests__/support/replies.ts";
import {
	buildPrompt,
	DEFAULT_ROLE,
	NO_DESCRIPTION,
	roleText,
} from "#core/brief/brief.ts";
import { KEY_UNSET, UNREADABLE } from "#core/output/reasons.ts";

const world = useWorld();
afterEach(() => mock.timers.reset());
const install = () => createExtension(world.imports)(world.pi);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const PREFIX = "model-router ";
const SUFFIX = " · typesafe jev-1.14.0 · 812/9 tok";

test("the factory registers the four handlers", () => {
	install();
	assert.deepEqual(Object.keys(world.handlers).sort(), [
		"before_subagent_spawn",
		"tool_call",
		"tool_execution_end",
		"tool_execution_update",
	]);
});

test("a request carries the tier and work questions, and the key goes in the header", async () => {
	install();
	await world.toolCall("c", { tasks: [{ task: "level0 Do it", name: "Foo" }] });
	assert.equal(world.sent.length, 1);
	assert.deepEqual(world.sent[0]?.body, {
		model: "jev-1.16.0",
		state: {
			role: DEFAULT_ROLE,
			description: "Foo",
			task: "level0 Do it",
		},
		questions: QUESTIONS,
	});
	assert.equal(world.sent[0]?.url, ENDPOINT);
	assert.equal(world.sent[0]?.authorization, `Bearer ${KEY}`);
});

test("the role is a user task agent's description, prepared as role text", async () => {
	const description = `  Plans\n the work with key sk-${"a".repeat(20)} ${"x".repeat(600)}`;
	world.project = { scope: "extended" };
	world.agents = [{ name: "task", source: "user", description }];
	install();
	await world.toolCall("c", { tasks: [{ task: "a" }, { task: "b" }] });
	const roles = world.sent.map(
		(s) => (s.body as { state: { role: string } }).state.role,
	);
	assert.deepEqual(roles, [roleText(description), roleText(description)]);
	assert.ok(!roles[0]?.includes("sk-"));
	assert.ok((roles[0]?.length ?? 0) <= 500);
});

for (const [name, agent] of [
	["no description", { name: "task", source: "user" }],
	["a blank description", { name: "task", source: "user", description: " " }],
] as const)
	test(`the user task agent with ${name} sends the neutral line`, async () => {
		world.project = { scope: "extended" };
		world.agents = [agent];
		install();
		await world.toolCall("c", { tasks: [{ task: "a" }] });
		const body = world.sent[0]?.body as { state: { role: string } };
		assert.equal(body.state.role, NO_DESCRIPTION);
	});

for (const [name, agent] of [
	[
		"a description",
		{ name: "task", source: "bundled", description: "Anything." },
	],
	["no description", { name: "task", source: "bundled" }],
] as const)
	test(`the bundled task agent with ${name} sends the default role`, async () => {
		world.agents = [agent];
		install();
		await world.toolCall("c", { tasks: [{ task: "a" }] });
		const body = world.sent[0]?.body as { state: { role: string } };
		assert.equal(body.state.role, DEFAULT_ROLE);
	});

// The key is joined at run time, so the owner-setup scan reads no key here.
test("an item's name is masked like the task text before it goes as the description", async () => {
	install();
	const key = ["sk", "a1B2c3D4e5F6g7H8"].join("-");
	await world.toolCall("c", {
		tasks: [{ task: "a", name: `Deploy with ${key}` }],
	});
	const body = world.sent[0]?.body as { state: { description: string } };
	assert.equal(body.state.description, "Deploy with ***");
});

test("an unnamed item has an empty description, and the batch context follows the task", async () => {
	install();
	await world.toolCall("c", {
		context: "Shared notes",
		tasks: [{ task: "a" }],
	});
	const body = world.sent[0]?.body as {
		state: { description: string; task: string };
	};
	assert.equal(body.state.description, "");
	assert.equal(body.state.task, buildPrompt("a", "Shared notes"));
});

test("an item's solutionSpace text follows its task text, and a blank or non-text one is left out", async () => {
	install();
	await world.toolCall("c", {
		tasks: [
			{ task: "level0 a", solutionSpace: " cause open " },
			{ task: "level0 b", solutionSpace: "" },
			{ task: "level0 c", solutionSpace: "   " },
			{ task: "level0 d", solutionSpace: null },
			{ task: "level0 e", solutionSpace: 7 },
		],
	});
	const tasks = world.sent.map(
		(s) => (s.body as { state: { task: string } }).state.task,
	);
	assert.deepEqual(tasks.sort(), [
		"level0 a\n\nSolution space:\ncause open",
		"level0 b",
		"level0 c",
		"level0 d",
		"level0 e",
	]);
});

test("the environment cannot move the request", async () => {
	setEnv("TYPESAFE_BASE_URL", "https://example.invalid/v1");
	try {
		install();
		await world.toolCall("c", { tasks: [{ task: "a" }] });
	} finally {
		setEnv("TYPESAFE_BASE_URL", undefined);
	}
	assert.deepEqual(
		world.sent.map((s) => s.url),
		[ENDPOINT],
	);
});

test("a project narrowing auto sends the request to its provider with that provider's key", async () => {
	install();
	world.lockfile = lockfileWith({ gateway: "auto" });
	world.project = { gateway: "openrouter" };
	await world.toolCall("c", { tasks: [{ task: "level0 a" }] });
	assert.deepEqual(
		world.sent.map((s) => [s.url, s.authorization]),
		[[OR_ENDPOINT, `Bearer ${OR_KEY}`]],
	);
	assert.equal(
		world.notes[0],
		`${PREFIX}task 1: L0 @smol · high · p=0.90/0.90 · openrouter jev-1.14.0 · 812/9 tok`,
	);
});

test("direct-us sends one request to the US-only TypeSafe address with the TypeSafe key", async () => {
	install();
	world.lockfile = lockfileWith({ gateway: "direct-us" });
	await world.toolCall("c", { tasks: [{ task: "level0 a" }] });
	assert.deepEqual(
		world.sent.map((s) => [s.url, s.authorization]),
		[["https://api.us.typesafe.ai/v1/systemone", `Bearer ${KEY}`]],
	);
});

test("direct-us with google skips, looks up no key and sends nothing", async () => {
	install();
	world.lockfile = lockfileWith({ provider: "google", gateway: "direct-us" });
	await world.toolCall("c", { tasks: [{ task: "level0 a" }] });
	assert.equal(world.sent.length, 0);
	assert.deepEqual(world.asked, []);
	assert.deepEqual(world.notes, [
		`${PREFIX}task 1: skipped, no US-only address for google: run setup`,
	]);
});

test("openrouter-us with google sends one request to the US-only OpenRouter address with the OpenRouter key", async () => {
	install();
	world.lockfile = lockfileWith({
		provider: "google",
		gateway: "openrouter-us",
	});
	await world.toolCall("c", { tasks: [{ task: "level0 a" }] });
	assert.deepEqual(
		world.sent.map((s) => [s.url, s.authorization]),
		[["https://us.openrouter.ai/api/v1/decisions", `Bearer ${OR_KEY}`]],
	);
});

test("the setting is read for each batch, so a change needs no reload", async () => {
	install();
	await world.toolCall("c", { tasks: [{ task: "a" }] });
	world.lockfile = lockfileWith({ gateway: "openrouter" });
	await world.toolCall("d", { tasks: [{ task: "a" }] });
	assert.deepEqual(
		world.sent.map((s) => s.url),
		[ENDPOINT, OR_ENDPOINT],
	);
});

test("the input is never changed and the handler returns nothing", async () => {
	install();
	const input = { context: "c", tasks: [{ task: "level2 a", name: "n" }] };
	const before = structuredClone(input);
	assert.equal(await world.toolCall("c", input), undefined);
	assert.deepEqual(input, before);
});

test("the batch makes one line with one entry per scored item", async () => {
	install();
	await world.toolCall("c", {
		tasks: [
			{ task: "level0 a" },
			{ task: "level1 b", agent: "task" },
			{ task: "level2 c" },
		],
	});
	assert.deepEqual(world.notes, [
		`${PREFIX}task 1: L0 @smol · high · p=0.90/0.90${SUFFIX} | task 2: L1 middle model unset · medium · p=0.90/0.90${SUFFIX} | task 3: L2 @slow · medium · p=0.90/0.90${SUFFIX}`,
	]);
});

test("only items for the task agent with a task text are scored, numbered by position", async () => {
	install();
	await world.toolCall("c", {
		tasks: [
			{ task: "x", agent: "explore" },
			{ task: 42 },
			{ task: "" },
			{ agent: "task" },
			"text",
			null,
			{ task: "level2 a" },
		],
	});
	assert.equal(world.sent.length, 1);
	assert.match(world.notes[0] ?? "", /^model-router task 7: L2 @slow /);
});

test("other tools, other shapes and nothing eligible send and say nothing", async () => {
	install();
	await world.toolCall("c", { tasks: [{ task: "a" }] }, "bash");
	for (const input of [
		undefined,
		null,
		{},
		{ tasks: [] },
		{ tasks: "do it" },
		{ tasks: [{ task: "x", agent: "explore" }] },
	])
		await world.toolCall("c", input);
	assert.equal(world.sent.length, 0);
	assert.equal(world.notes.length, 0);
	assert.equal(world.stderr.length, 0);
});

const closed: [string, string, () => void][] = [
	[KEY_UNSET, "key", () => (world.credential = async () => undefined)],
	[UNREADABLE, "settings", () => (world.lockfile = "{")],
	[
		"task model role set",
		"role",
		() => (world.config.modelRoles = { task: "m" }),
	],
	[
		"task model override set",
		"override",
		() => (world.config["task.agentModelOverrides"] = { task: "m" }),
	],
	[
		"task agent disabled",
		"disabled",
		() => (world.config["task.disabledAgents"] = ["task"]),
	],
	["custom task agent", "agent", () => (world.agents = [])],
];
for (const [reason, name, close] of closed)
	test(`a closed ${name} gate sends nothing and the line names the reason`, async () => {
		install();
		close();
		await world.toolCall("c", { tasks: [{ task: "a" }, { task: "b" }] });
		assert.equal(world.sent.length, 0);
		assert.deepEqual(world.notes, [
			`${PREFIX}task 1: skipped, ${reason} | task 2: skipped, ${reason}`,
		]);
	});

test("no model in any slot still scores each item and sets the effort", async () => {
	install();
	world.config.modelRoles = {};
	world.resolvable.clear();
	await world.toolCall("c", {
		tasks: [{ task: "level0 a" }, { task: "level1 b" }, { task: "level2 c" }],
	});
	assert.equal(world.sent.length, 3);
	assert.deepEqual(world.notes, [
		`${PREFIX}task 1: L0 small model unset · high · p=0.90/0.90${SUFFIX} | task 2: L1 middle model unset · medium · p=0.90/0.90${SUFFIX} | task 3: L2 large model unset · medium · p=0.90/0.90${SUFFIX}`,
	]);
	assert.deepEqual(await world.spawn("c:2", { patterns: ["prov/parent"] }), {
		model: ["prov/parent:medium"],
		note: `${PREFIX}L2 large model unset · medium · p=0.90/0.90${SUFFIX}`,
	});
});

test("a role omp does not resolve reads as unset in the batch", async () => {
	install();
	world.resolvable.delete("@smol");
	await world.toolCall("c", { tasks: [{ task: "level0 a" }] });
	assert.deepEqual(world.notes, [
		"model-router task 1: L0 small model unset · high · p=0.90/0.90 · typesafe jev-1.14.0 · 812/9 tok",
	]);
});

test("a set middle role gives level 1 its role and the effort", async () => {
	install();
	world.resolvable.add("@midl");
	world.config.modelRoles = {
		smol: "prov/small",
		midl: "prov/mid",
		slow: "prov/large",
	};
	await world.toolCall("c", { tasks: [{ task: "level1 a" }] });
	assert.deepEqual(world.notes, [
		`${PREFIX}task 1: L1 @midl · medium · p=0.90/0.90${SUFFIX}`,
	]);
	assert.deepEqual(await world.spawn("c:0", { patterns: ["prov/parent"] }), {
		model: "@midl:medium",
		note: `${PREFIX}L1 @midl · medium · p=0.90/0.90${SUFFIX}`,
	});
});

test("a closed gate stores nothing for the spawn", async () => {
	install();
	world.config.modelRoles = { task: "m" };
	await world.toolCall("c", { tasks: [{ task: "level2 a" }] });
	world.config.modelRoles = {};
	assert.equal(await world.spawn("c:0"), undefined);
});

test("an item the request cannot score is skipped with its category", async () => {
	install();
	world.answer = async (sent) =>
		JSON.stringify(sent.body).includes("bad")
			? scoringReply(401, { error: "no" })
			: scoringReply(200, systemOneAnswer(2, 1));
	await world.toolCall("c", { tasks: [{ task: "bad" }, { task: "good" }] });
	assert.equal(
		world.notes[0],
		`${PREFIX}task 1: skipped, HTTP 401 | task 2: L2 @slow · medium · p=0.90/0.90${SUFFIX}`,
	);
	assert.ok(!(world.notes[0] ?? "").includes(KEY));
});

test("a reply without the work answer is a bad reply", async () => {
	install();
	world.answer = async () => scoringReply(200, systemOneAnswer(0));
	await world.toolCall("c", { tasks: [{ task: "a" }] });
	assert.equal(world.notes[0], `${PREFIX}task 1: skipped, bad reply`);
});

test("a reply without the tier answer is a bad reply", async () => {
	install();
	world.answer = async () => scoringReply(200, { model: "jev", answers: {} });
	await world.toolCall("c", { tasks: [{ task: "a" }] });
	assert.equal(world.notes[0], `${PREFIX}task 1: skipped, bad reply`);
});

test("without a UI the line goes to standard error", async () => {
	install();
	world.hasUI = false;
	await world.toolCall("c", { tasks: [{ task: "level0 a" }] });
	assert.equal(world.notes.length, 0);
	assert.equal(world.stderr.length, 1);
	assert.match(world.stderr[0] ?? "", /^model-router task 1: L0 @smol .*\n$/);
});

test("a throwing notification does not reach omp, and the decision still waits for its spawn", async () => {
	install();
	const ctx = {
		cwd: "/work",
		hasUI: true,
		ui: {
			notify: () => {
				throw new Error("ui gone");
			},
		},
		modelRegistry: {
			getApiKeyWithCredentialForProvider: async () => ({ apiKey: KEY }),
		},
		models: { resolve: () => ({}) },
	};
	const handler = world.handler("tool_call");
	const event = {
		toolName: "task",
		toolCallId: "c",
		input: { tasks: [{ task: "level2 a" }] },
	};
	assert.equal(await handler(event, ctx), undefined);
	assert.equal((await world.spawn("c:0"))?.model, "@slow:medium");
});

test("a hostile event does not throw", async () => {
	install();
	const handler = world.handler("tool_call");
	const hostile = { toolName: "task", toolCallId: "c" };
	Object.defineProperty(hostile, "input", {
		get() {
			throw new Error("no input");
		},
	});
	for (const event of [hostile, null, undefined])
		assert.equal(await handler(event, null), undefined);
	assert.equal(world.sent.length, 0);
});

test("at most four items are scored at once", async () => {
	install();
	let inFlight = 0;
	let peak = 0;
	world.answer = async () => {
		inFlight += 1;
		peak = Math.max(peak, inFlight);
		await wait(15);
		inFlight -= 1;
		return scoringReply(200, systemOneAnswer(1, 1));
	};
	const tasks = Array.from({ length: 10 }, (_, i) => ({ task: `task ${i}` }));
	await world.toolCall("c", { tasks });
	assert.equal(peak, 4);
	assert.equal(world.sent.length, 10);
	assert.equal(world.notes.length, 1);
});

const entriesOf = (note: string | undefined) =>
	(note ?? "").slice(PREFIX.length).split(" | ");
const count = (url: string) => world.sent.filter((s) => s.url === url).length;

test("in an outage, items that start later in the batch pass over the failed provider", async () => {
	install();
	world.lockfile = lockfileWith({ gateway: "auto" });
	world.answer = async ({ url }) =>
		url === ENDPOINT
			? scoringReply(503, { error: "down" })
			: scoringReply(200, systemOneAnswer(1, 1));
	const tasks = Array.from({ length: 6 }, (_, i) => ({ task: `task ${i}` }));
	await world.toolCall("c", { tasks });
	assert.equal(count(ENDPOINT), 4);
	assert.equal(count(OR_ENDPOINT), 6);
	assert.deepEqual(entriesOf(world.notes[0]), [
		"task 1: L1 middle model unset · medium · p=0.90/0.90 · openrouter jev-1.14.0 · 812/9 tok · typesafe HTTP 503",
		"task 2: L1 middle model unset · medium · p=0.90/0.90 · openrouter jev-1.14.0 · 812/9 tok · typesafe HTTP 503",
		"task 3: L1 middle model unset · medium · p=0.90/0.90 · openrouter jev-1.14.0 · 812/9 tok · typesafe HTTP 503",
		"task 4: L1 middle model unset · medium · p=0.90/0.90 · openrouter jev-1.14.0 · 812/9 tok · typesafe HTTP 503",
		"task 5: L1 middle model unset · medium · p=0.90/0.90 · openrouter jev-1.14.0 · 812/9 tok",
		"task 6: L1 middle model unset · medium · p=0.90/0.90 · openrouter jev-1.14.0 · 812/9 tok",
	]);
	await world.toolCall("d", { tasks: [{ task: "a" }] });
	assert.equal(count(ENDPOINT), 5);
});

test("an item that starts while another waits on its fallback already passes over the failed provider", async () => {
	install();
	world.lockfile = lockfileWith({ gateway: "auto" });
	let fellBack = () => {};
	const fallbackSent = new Promise<void>((resolve) => {
		fellBack = resolve;
	});
	let lastStarted = () => {};
	const lastSent = new Promise<void>((resolve) => {
		lastStarted = resolve;
	});
	world.answer = async ({ url, body }) => {
		const { task } = (body as { state: { task: string } }).state;
		if (task.startsWith("task 4")) lastStarted();
		if (task.startsWith("task 0")) {
			if (url === ENDPOINT) return scoringReply(503, { error: "down" });
			fellBack();
			await lastSent;
		} else if (url === ENDPOINT) await fallbackSent;
		return scoringReply(200, systemOneAnswer(1, 1));
	};
	const tasks = Array.from({ length: 5 }, (_, i) => ({ task: `task ${i}` }));
	await world.toolCall("c", { tasks });
	assert.equal(count(ENDPOINT), 4);
	assert.equal(count(OR_ENDPOINT), 2);
	assert.deepEqual(entriesOf(world.notes[0]), [
		"task 1: L1 middle model unset · medium · p=0.90/0.90 · openrouter jev-1.14.0 · 812/9 tok · typesafe HTTP 503",
		"task 2: L1 middle model unset · medium · p=0.90/0.90 · typesafe jev-1.14.0 · 812/9 tok",
		"task 3: L1 middle model unset · medium · p=0.90/0.90 · typesafe jev-1.14.0 · 812/9 tok",
		"task 4: L1 middle model unset · medium · p=0.90/0.90 · typesafe jev-1.14.0 · 812/9 tok",
		"task 5: L1 middle model unset · medium · p=0.90/0.90 · openrouter jev-1.14.0 · 812/9 tok",
	]);
});

test("a skip after two attempts names both providers, a later one-attempt skip does not", async () => {
	install();
	world.lockfile = lockfileWith({ gateway: "auto" });
	world.answer = async ({ url }) =>
		scoringReply(url === ENDPOINT ? 503 : 401, { error: "no" });
	const tasks = Array.from({ length: 5 }, (_, i) => ({ task: `task ${i}` }));
	await world.toolCall("c", { tasks });
	assert.deepEqual(entriesOf(world.notes[0]), [
		...[1, 2, 3, 4].map(
			(n) => `task ${n}: skipped, typesafe HTTP 503, openrouter HTTP 401`,
		),
		"task 5: skipped, HTTP 401",
	]);
});

test("one 10 s limit covers the batch: running and queued items are skipped as timeout", async () => {
	install();
	mock.timers.enable({ apis: ["setTimeout", "Date"] });
	world.answer = (_sent, _n, signal) =>
		new Promise((_resolve, reject) =>
			signal.addEventListener("abort", () => reject(signal.reason)),
		);
	const tasks = Array.from({ length: 6 }, (_, i) => ({ task: `task ${i}` }));
	const pending = world.toolCall("c", { tasks });
	// The settings read is real file I/O, so the limit starts once the first requests are out.
	while (world.sent.length < 4)
		await new Promise((resolve) => setImmediate(resolve));
	mock.timers.tick(9999);
	await new Promise((resolve) => setImmediate(resolve));
	assert.equal(world.notes.length, 0);
	mock.timers.tick(1);
	await pending;
	const entries = (world.notes[0] ?? "").slice(PREFIX.length).split(" | ");
	assert.equal(entries.length, 6);
	for (const [i, entry] of entries.entries())
		assert.equal(entry, `task ${i + 1}: skipped, timeout`);
	assert.equal(world.sent.length, 4);
});

const TIMEOUT = "extensionHandlers.toolCallTimeoutMs";
const flush = () => new Promise((resolve) => setImmediate(resolve));

// The key lookup takes the given time on the mocked clock.
const slowKey = (ms: number) => {
	world.credential = (provider) =>
		new Promise((resolve) =>
			setTimeout(() => resolve(provider === "typesafe" ? KEY : undefined), ms),
		);
};
const passKey = async (ms: number) => {
	while (world.asked.length === 0) await flush();
	mock.timers.tick(ms);
};
const hangingAnswer = () => {
	world.answer = (_sent, _n, signal) =>
		new Promise((_resolve, reject) =>
			signal.addEventListener("abort", () => reject(signal.reason)),
		);
};

test("gates that use up the deadline leave nothing to send, and the item skips as timeout", async () => {
	world.config[TIMEOUT] = 3000;
	install();
	mock.timers.enable({ apis: ["setTimeout", "Date"] });
	slowKey(2500);
	hangingAnswer();
	const pending = world.toolCall("c", { tasks: [{ task: "level2 a" }] });
	await passKey(2500);
	while (world.notes.length === 0 && world.sent.length === 0) await flush();
	assert.deepEqual(world.sent, []);
	assert.deepEqual(world.notes, [`${PREFIX}task 1: skipped, timeout`]);
	await pending;
});

test("the gates' time counts against the deadline: scoring gets only what is left", async () => {
	world.config[TIMEOUT] = 4000;
	install();
	mock.timers.enable({ apis: ["setTimeout", "Date"] });
	slowKey(500);
	hangingAnswer();
	const pending = world.toolCall("c", { tasks: [{ task: "level2 a" }] });
	await passKey(500);
	while (world.sent.length < 1) await flush();
	mock.timers.tick(1499);
	await flush();
	assert.equal(world.notes.length, 0);
	mock.timers.tick(1);
	await pending;
	assert.deepEqual(world.notes, [`${PREFIX}task 1: skipped, timeout`]);
});

test("a tool call timeout under 3 s skips every item, reads no key and sends nothing", async () => {
	world.config[TIMEOUT] = 2500;
	install();
	const result = await world.toolCall("c", {
		tasks: [{ task: "level2 a" }, { task: "level0 b" }],
	});
	assert.equal(result, undefined);
	const reason = "skipped, tool call timeout 2500 ms leaves 500 ms to route";
	assert.deepEqual(world.notes, [
		`${PREFIX}task 1: ${reason} | task 2: ${reason}`,
	]);
	assert.deepEqual(world.sent, []);
	assert.deepEqual(world.asked, []);
});

test("a tool call timeout of 3 s still routes", async () => {
	world.config[TIMEOUT] = 3000;
	install();
	await world.toolCall("c", { tasks: [{ task: "level2 a" }] });
	assert.equal(world.sent.length, 1);
	assert.deepEqual(world.notes, [
		`${PREFIX}task 1: L2 @slow · medium · p=0.90/0.90${SUFFIX}`,
	]);
});

for (const [timeout, limit] of [
	[4000, 2000],
	[9000, 7000],
	[60000, 10000],
	["x", 10000],
] as const)
	test(`a tool call timeout of ${timeout} gives the batch ${limit} ms`, async () => {
		world.config[TIMEOUT] = timeout;
		install();
		mock.timers.enable({ apis: ["setTimeout", "Date"] });
		world.answer = (_sent, _n, signal) =>
			new Promise((_resolve, reject) =>
				signal.addEventListener("abort", () => reject(signal.reason)),
			);
		const pending = world.toolCall("c", { tasks: [{ task: "level2 a" }] });
		while (world.sent.length < 1)
			await new Promise((resolve) => setImmediate(resolve));
		mock.timers.tick(limit - 1);
		await new Promise((resolve) => setImmediate(resolve));
		assert.equal(world.notes.length, 0);
		mock.timers.tick(1);
		await pending;
		assert.deepEqual(world.notes, [`${PREFIX}task 1: skipped, timeout`]);
	});
