import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, mock } from "node:test";
import type { Batch } from "#adapters/omp/gates.ts";
import type {
	CommandSpec,
	Context,
	DiscoveredAgent,
	Lookup,
	OmpImports,
	Pi,
	SpawnEvent,
	SpawnResult,
	ToolCallEvent,
	ToolProgressEvent,
	ToolReply,
	ToolSpec,
} from "#adapters/omp/types.ts";
import {
	scoringReply,
	systemOneAnswer,
} from "#core/__tests__/support/replies.ts";
import { TOOL_NAME } from "#core/options/settings.ts";
import { KEY_VARIABLES, plan } from "#core/providers/provider.ts";

export { scoringReply, systemOneAnswer };
export const KEY = "omp-key-0001";
export const OR_KEY = "omp-or-key-0003";
export const ENDPOINT = "https://api.typesafe.ai/v1/systemone";
export const OR_ENDPOINT = "https://openrouter.ai/api/v1/systemone";

export const KEY_VARIABLE = KEY_VARIABLES.typesafe;
export const OR_VARIABLE = KEY_VARIABLES.openrouter;
const VARIABLES = Object.values(KEY_VARIABLES);
const STORED: Readonly<Record<string, string>> = {
	typesafe: KEY,
	openrouter: OR_KEY,
};
const PLUGIN = "model-router-omp";
export const TASK_DESCRIPTION =
	"General-purpose agent for researching and executing multi-step tasks.";

// The global settings as omp's plugins lockfile stores them.
export const lockfileWith = (
	settings: Record<string, unknown>,
	plugin = PLUGIN,
) => ({
	plugins: {},
	settings: { [plugin]: settings },
});

export const lockfileScoped = (scope: unknown) => ({
	plugins: {},
	settings: { [PLUGIN]: { scope } },
});

export const throws = () => {
	throw new Error("boom");
};

// Imports whose settings read fails, once through the settings call and once through the lockfile.
export const unreadable = (imports: OmpImports) => [
	{ ...imports, getPluginSettings: async () => throws() },
	{ ...imports, getPluginsLockfile: throws },
];

export function setEnv(name: string, value: string | undefined): void {
	if (value === undefined) delete process.env[name];
	else process.env[name] = value;
}

type Sent = { url: string; body: unknown; authorization: string };
type Answer = (
	sent: Sent,
	count: number,
	signal: AbortSignal,
) => Promise<Response>;

// The fake settings hold the values the gates read. Setting a key to undefined makes it unreadable.
// The tool call timeout, the effort ceiling and per-task effort start unset, so omp's defaults apply.
type Config = {
	modelRoles: unknown;
	"task.agentModelOverrides": unknown;
	"task.disabledAgents": unknown;
	"extensionHandlers.toolCallTimeoutMs"?: unknown;
	"task.maxEffort"?: unknown;
	"task.maxEffortByModel"?: unknown;
	"task.enableEffort"?: unknown;
};

// A task text holding `level0`, `level1` or `level2` gets that tier from the fake Jev, and `work0` to `work2` that work level.
// Either level is 1 when the text names none.
const answerByTask: Answer = async ({ body }) => {
	const { task } = (body as { state: { task: string } }).state;
	const level = (name: string) =>
		Number(new RegExp(`${name}([012])`).exec(task)?.[1] ?? 1);
	return scoringReply(200, systemOneAnswer(level("level"), level("work")));
};

const newState = () => ({
	notes: [] as string[],
	stderr: [] as string[],
	sent: [] as Sent[],
	config: {} as Config,
	agents: [] as DiscoveredAgent[],
	resolvable: new Set<string>(),
	credential: (async (provider) => STORED[provider]) as (
		provider: string,
	) => Promise<string | undefined>,
	asked: [] as string[],
	// Each dialog the plugin opens, and what the fake person answers.
	dialogs: [] as { title: string; options: string[] }[],
	select: (async () => undefined) as () => Promise<string | undefined>,
	writes: [] as { plugin: string; key: string; value: string }[],
	commands: {} as Record<string, CommandSpec>,
	tools: {} as Record<string, ToolSpec>,
	// Written as JSON, a string is written as is, and undefined leaves no file.
	lockfile: { plugins: {}, settings: {} } as unknown,
	project: {} as Record<string, unknown>,
	// The name omp installed the plugin under; undefined means the name could not be read.
	plugin: PLUGIN as string | undefined,
	answer: answerByTask as Answer,
	hasUI: true,
	handlers: {} as Record<string, (...args: never[]) => unknown>,
});
type State = ReturnType<typeof newState>;

// The small and large roles are set; the middle role is not, as for a user who set none.
const freshConfig = (): Config => ({
	modelRoles: { smol: "prov/small", slow: "prov/large" },
	"task.agentModelOverrides": {},
	"task.disabledAgents": [],
});

function reset(state: State): void {
	Object.assign(state, newState(), {
		config: freshConfig(),
		agents: [
			{ name: "task", source: "bundled", description: TASK_DESCRIPTION },
		],
		resolvable: new Set(["@smol", "@slow"]),
	});
}

const fakeFetch = (state: State) => async (url: string, init: RequestInit) => {
	// Like the real fetch, an aborted signal fails before anything is sent.
	init.signal?.throwIfAborted();
	const sent: Sent = {
		url,
		body: JSON.parse(String(init.body)),
		authorization: new Headers(init.headers).get("authorization") ?? "",
	};
	state.sent.push(sent);
	return state.answer(sent, state.sent.length, init.signal as AbortSignal);
};

const buildLookup =
	(state: State): Lookup =>
	(id) => {
		const value = (state.config as Record<string, unknown>)[id];
		return value === undefined ? undefined : { get: () => value };
	};

const lockSettings = (state: State, name: string): unknown => {
	const lock =
		typeof state.lockfile === "string"
			? JSON.parse(state.lockfile)
			: state.lockfile;
	return (lock as { settings?: Record<string, unknown> })?.settings?.[name];
};

/**
 * Returns the omp imports over the fake state. Like omp, the effective settings
 * are the lockfile's merged with the project's, and the project settings apply
 * only under the state's plugin name. The lockfile goes to disk as the state
 * holds it, and a state with no lockfile leaves no file. A write lands in the
 * lockfile and validates nothing.
 */
const buildImports = (state: State, dir: () => string): OmpImports => ({
	get plugin() {
		return state.plugin;
	},
	lookup: buildLookup(state),
	getPluginsLockfile: () => {
		const path = join(dir(), "omp-plugins.lock.json");
		const { lockfile } = state;
		if (lockfile === undefined) rmSync(path, { force: true });
		else
			writeFileSync(
				path,
				typeof lockfile === "string" ? lockfile : JSON.stringify(lockfile),
			);
		return path;
	},
	getPluginSettings: async (name) => ({
		...(lockSettings(state, name) as object),
		...(name === state.plugin ? state.project : {}),
	}),
	// Like omp, the write lands in the lockfile and validates nothing.
	writeSetting: async (_cwd, plugin, key, value) => {
		state.writes.push({ plugin, key, value });
		const lock = state.lockfile as {
			settings: Record<string, Record<string, unknown>>;
		};
		lock.settings[plugin] = { ...lock.settings[plugin], [key]: value };
	},
});

const buildPi = (state: State): Pi => ({
	on: (event, handler) => {
		state.handlers[event] = handler as never;
	},
	registerCommand: (name, command) => {
		state.commands[name] = command;
	},
	registerTool: (tool) => {
		state.tools[tool.name] = tool;
	},
	// A schema is recorded as plain data for the tests to read.
	zod: {
		object: (shape) => ({ shape }),
		enum: (values) => ({
			values,
			optional: () => ({ values, optional: true }),
		}),
		string: () => ({
			type: "string",
			optional: () => ({ type: "string", optional: true }),
		}),
	},
	pi: {
		settings: {},
		discoverAgents: async () => ({ agents: state.agents }),
	},
});

// Like omp, a role gives the model its value names, and any other spec names its model itself.
function modelOf({ config }: State, spec: string) {
	const roles = config.modelRoles as Record<string, unknown> | undefined;
	const name = spec.startsWith("@") ? roles?.[spec.slice(1)] : spec;
	const [provider = "", id = ""] = String(name).split("/");
	return { provider, id };
}

const buildCtx = (state: State) => (): Context => ({
	cwd: "/work",
	hasUI: state.hasUI,
	ui: {
		notify: (message) => void state.notes.push(message),
		select: (title, options) => {
			state.dialogs.push({ title, options });
			return state.select();
		},
	},
	modelRegistry: {
		getApiKeyWithCredentialForProvider: async (provider) => {
			state.asked.push(provider);
			const apiKey = await state.credential(provider);
			return apiKey === undefined ? undefined : { apiKey };
		},
	},
	models: {
		resolve: (spec) =>
			state.resolvable.has(spec) ? modelOf(state, spec) : undefined,
	},
});

const buildEvents = (state: State) => {
	const ctx = buildCtx(state);
	const call = <T>(name: string, ...args: unknown[]) =>
		(state.handlers[name] as (...a: unknown[]) => T)(...args);
	return {
		// The handler as omp would call it, with whatever arguments the test hands it.
		handler:
			(name: string) =>
			(...args: unknown[]) =>
				call<Promise<unknown>>(name, ...args),
		toolCall: (id: string, input: unknown, toolName = "task") =>
			call<Promise<undefined>>(
				"tool_call",
				{
					toolName,
					toolCallId: id,
					input,
				} satisfies ToolCallEvent,
				ctx(),
			),
		update: (id: string, progress: unknown[]) =>
			call<Promise<void>>("tool_execution_update", {
				toolName: "task",
				toolCallId: id,
				partialResult: { details: { progress } },
			} satisfies ToolProgressEvent),
		end: (id: string, progress?: unknown[]) =>
			call<Promise<void>>("tool_execution_end", {
				toolName: "task",
				toolCallId: id,
				result: { details: { progress } },
			} satisfies ToolProgressEvent),
		spawn: (spawnKey: string | undefined, extra: Partial<SpawnEvent> = {}) =>
			call<Promise<SpawnResult | undefined>>(
				"before_subagent_spawn",
				{
					agent: "task",
					invocationKind: "task",
					...(spawnKey === undefined ? {} : { spawnKey }),
					...extra,
				} satisfies SpawnEvent,
				ctx(),
			),
	};
};

export function useWorld() {
	const state = newState();
	let saved: (string | undefined)[] = [];
	let dir = "";
	beforeEach(() => {
		saved = VARIABLES.map((name) => process.env[name]);
		for (const name of VARIABLES) setEnv(name, undefined);
		dir = mkdtempSync(join(tmpdir(), "omp-lock-"));
		reset(state);
		mock.method(process.stderr, "write", (text: string) => {
			state.stderr.push(text);
			return true;
		});
		mock.method(globalThis, "fetch", fakeFetch(state));
	});
	afterEach(() => {
		mock.restoreAll();
		for (const [i, name] of VARIABLES.entries()) setEnv(name, saved[i]);
		rmSync(dir, { recursive: true, force: true });
	});

	return Object.assign(state, buildEvents(state), {
		imports: buildImports(state, () => dir),
		pi: buildPi(state),
		ctx: buildCtx(state),
		// The tool's text for one call, as the model reads it.
		callTool: async (params: unknown): Promise<string> => {
			const tool = state.tools[TOOL_NAME] as ToolSpec;
			const reply: ToolReply = await tool.execute(
				"call",
				params,
				undefined,
				undefined,
				buildCtx(state)(),
			);
			return reply.content[0]?.text ?? "";
		},
		runCommand: (name: string, args: string) =>
			(state.commands[name] as CommandSpec).handler(args, buildCtx(state)()),
	});
}

// Each host call in order: the dialog reads the settings before it asks and again before it writes.
export function logged(
	world: ReturnType<typeof useWorld>,
	install: (imports: OmpImports) => void,
	answer: string,
) {
	const log: string[] = [];
	install({
		...world.imports,
		getPluginSettings: async (name, cwd) => {
			log.push("read");
			return world.imports.getPluginSettings(name, cwd);
		},
		writeSetting: async (cwd, plugin, key, value) => {
			log.push(`write ${key}=${value}`);
			return world.imports.writeSetting(cwd, plugin, key, value);
		},
	});
	world.select = async () => {
		log.push("select");
		return answer;
	};
	return log;
}

// A batch that scores through the typesafe key, over the agents omp discovered.
export const batch = (agents: DiscoveredAgent[]): Batch => ({
	attempts: plan(
		{ provider: "typesafe", gateway: "direct" },
		{ typesafe: "ts-key" },
	),
	facts: {
		scope: "core",
		roles: {},
		overrides: {},
		disabled: [],
		agents,
		models: {
			small: { state: "set", model: "@smol" },
			middle: { state: "unset" },
			large: { state: "set", model: "@slow" },
		},
		maxEffort: undefined,
		modelCaps: undefined,
		effortEnabled: false,
		modelOf: () => undefined,
	},
});
