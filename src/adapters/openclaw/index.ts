import { LINE_PREFIX } from "#core/output/line.ts";
import {
	deadlineFor,
	HANDLER_MARGIN_MS,
	MIN_DEADLINE_MS,
	MIN_TIMEOUT_MS,
} from "#core/scoring/handler-deadline.ts";
import { ROUTING_LIMIT_MS } from "#core/scoring/limit.ts";
import { realClock } from "#utils/clock.ts";
import { isRecord } from "#utils/guards.ts";
import { appendBriefText, PROMPT_HOOK } from "./brief-text.ts";
import { registerConfigCommands, registerConfigTool } from "./config.ts";
import {
	createBeforeToolCall,
	HOOK,
	type RouterDeps,
	SPAWN_TOOL,
} from "./router.ts";
import { PLUGIN_ID, pluginEntry } from "./settings.ts";
import type { OpenClawApi, OpenClawConfig, RegistrationMode } from "./types.ts";

const HOOK_TIMEOUT_MAX_MS = 600000;
// The timeout the plugin registers its hook with: the routing limit plus the margin.
const HOOK_TIMEOUT_MS = ROUTING_LIMIT_MS + HANDLER_MARGIN_MS;

/**
 * Tells whether a value is an integer timeout above 0 and at most
 * HOOK_TIMEOUT_MAX_MS. Never throws.
 */
const usable = (value: unknown): value is number =>
	typeof value === "number" &&
	Number.isInteger(value) &&
	value > 0 &&
	value <= HOOK_TIMEOUT_MAX_MS;

/**
 * Returns the timeout in milliseconds that OpenClaw applies to the hook. The
 * precedence is the per-hook timeout, then the timeout of all the plugin's
 * hooks, then the value the plugin registers with. A value that is not usable is
 * skipped. Never throws.
 */
function effectiveTimeout(config: OpenClawConfig): number {
	const hooks = pluginEntry(config)?.hooks;
	const perHook = isRecord(hooks?.timeouts)
		? hooks.timeouts.before_tool_call
		: undefined;
	return [perHook, hooks?.timeoutMs].find(usable) ?? HOOK_TIMEOUT_MS;
}

/**
 * Logs a warning under the line prefix. Never throws, because a logger that
 * throws cannot report anything.
 */
function warn(api: OpenClawApi, message: string): void {
	try {
		api.logger.warn(LINE_PREFIX + message);
	} catch {
		// A logger that throws cannot report anything.
	}
}

// A Gateway registers a plugin once per pass, and each pass fills its own registry. An agent run
// reads the tool from the full, discovery and tool-discovery registries. Chat dispatch reads
// the commands from the full and discovery registries, and the discovery one wins inside a
// turn. A chat turn scoped to a discovery registry runs its hooks from that registry alone,
// so the hook goes into full and discovery. In the setup and CLI modes OpenClaw drops all
// three registrations.
const TOOL_MODES: readonly RegistrationMode[] = [
	"full",
	"discovery",
	"tool-discovery",
];
const COMMAND_MODES: readonly RegistrationMode[] = ["full", "discovery"];
const HOOK_MODES: readonly RegistrationMode[] = ["full", "discovery"];

/**
 * Registers the before_tool_call hook. In the full pass it first warns when the
 * hook timeout leaves too little time to route, so the warning comes once per
 * Gateway start and not once per discovery pass.
 */
function registerRouting(api: OpenClawApi, deps: RouterDeps): void {
	const timeout = effectiveTimeout(api.config);
	const deadline = deadlineFor(timeout);
	if (api.registrationMode === "full" && deadline < MIN_DEADLINE_MS)
		warn(
			api,
			`the hook timeout is ${timeout} ms, which leaves ${deadline} ms to route; the plugin routes nothing. Set it to ${MIN_TIMEOUT_MS} ms or more.`,
		);
	api.on(HOOK, createBeforeToolCall(api, deadline, deps), {
		matcher: [SPAWN_TOOL],
		priority: 100,
		timeoutMs: HOOK_TIMEOUT_MS,
	});
}

/**
 * Registers the before_prompt_build hook that adds the brief text, only when the
 * operator granted conversation access and set neither prompt-change key to false.
 * OpenClaw would refuse the registration otherwise, with a warning of its own, so
 * the plugin stays silent. A throw logs one warning and leaves routing on.
 */
function registerBriefText(api: OpenClawApi): void {
	const hooks = pluginEntry(api.config)?.hooks;
	const granted = hooks?.allowConversationAccess === true;
	// allowPromptInjection is the older name of allowPromptModification.
	const promptChangeRefused =
		hooks?.allowPromptModification === false ||
		hooks?.allowPromptInjection === false;
	if (!granted || promptChangeRefused) return;
	try {
		api.on(PROMPT_HOOK, appendBriefText);
	} catch {
		warn(
			api,
			`the ${PROMPT_HOOK} hook did not register, so the brief text is off; routing is unchanged.`,
		);
	}
}

/**
 * Registers what the registration mode keeps. The config tool goes into the full,
 * discovery and tool-discovery passes, and the setting commands and the
 * before_tool_call and before_prompt_build hooks into the full and discovery
 * passes, so no registry holds a name twice. The timeout warning belongs to the
 * full pass alone. The setup and CLI modes register nothing. Never throws: a
 * failure logs a warning and leaves the plugin inert.
 */
function register(api: OpenClawApi, deps: RouterDeps): void {
	try {
		const mode = api.registrationMode;
		// The config tool and the commands register before the hook, so a throw leaves routing off.
		if (TOOL_MODES.includes(mode)) registerConfigTool(api, deps.env);
		if (COMMAND_MODES.includes(mode)) registerConfigCommands(api, deps.env);
		if (HOOK_MODES.includes(mode)) {
			registerRouting(api, deps);
			registerBriefText(api);
		}
	} catch {
		warn(api, "registration failed; the plugin is inert.");
	}
}

export function createPlugin(
	deps: RouterDeps = {
		// A lookup at each call, so a host that replaces the global fetch later is not bypassed.
		fetchFn: (url, init) => fetch(url, init),
		clock: realClock,
		env: process.env,
	},
) {
	return { id: PLUGIN_ID, register: (api: OpenClawApi) => register(api, deps) };
}

export default createPlugin();
