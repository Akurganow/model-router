import { FIXED_ROLE, NO_DESCRIPTION, roleText } from "#core/brief/brief.ts";
import type { Settings } from "#core/options/settings.ts";
import {
	agentDiscoveryFailed,
	agentUnknown,
	CALLER_EFFORT,
	CONFIG_EFFORT,
	KEY_UNSET,
	outsideCoreScope,
	SUBAGENT_MODEL_SET,
	setsOwnModel,
	UNREADABLE,
} from "#core/output/reasons.ts";
import type { NoChoice } from "#core/providers/provider.ts";
import { isRecord, isSet } from "#utils/guards.ts";
import { nonEmpty } from "#utils/text.ts";
import { findAgent, sameAgent } from "./agents.ts";
import type { SpawnRequest } from "./params.ts";
import type { OpenClawConfig } from "./types.ts";

type EffortRule =
	| { readonly kind: "set" }
	| {
			readonly kind: "keep";
			readonly label: typeof CALLER_EFFORT | typeof CONFIG_EFFORT;
	  };

// A spawn passes silently, is skipped with a reason, or is routed for its target agent with this role and effort rule.
export type Gate =
	| { readonly outcome: "pass" }
	| { readonly outcome: "skip"; readonly reason: string }
	| {
			readonly outcome: "route";
			// Unset when the spawn is the requesting agent itself and the context names no requester.
			readonly target: string | undefined;
			readonly role: string;
			readonly effort: EffortRule;
			readonly task: string;
			// The spawn's label, else its task name, else empty.
			readonly description: string;
			// The checked settings, narrowed by the gate, for the scoring that follows.
			readonly chosen: Settings;
	  };

export type GateInput = {
	readonly spawn: SpawnRequest;
	readonly requester: string | undefined;
	// Undefined when the live config could not be read.
	readonly config: OpenClawConfig | undefined;
	// The checked settings: a NoChoice skips the spawn.
	readonly chosen: Settings | NoChoice;
	// True when a key is set for any key holder the settings allow.
	readonly hasKey: boolean;
};

const PASS: Gate = { outcome: "pass" };
const skip = (reason: string): Gate => ({ outcome: "skip", reason });
const NO_MODEL_VALUE = "default";

/**
 * Returns the value at the path inside a value, or undefined when a step is not
 * an own key of a record. OpenClaw's config is user-written JSON, so every step
 * down it is checked. Never throws.
 */
function at(value: unknown, ...path: string[]): unknown {
	let node = value;
	for (const key of path) {
		if (!isRecord(node) || !Object.hasOwn(node, key)) return undefined;
		node = node[key];
	}
	return node;
}

const agentField = (
	config: OpenClawConfig | undefined,
	id: string | undefined,
	...path: string[]
) => at(findAgent(config, id), ...path);

/**
 * Tells whether a spawn's model names a model: false when undefined or when it
 * reads "default" in any case. OpenClaw's `normalizeToolModelOverride` gives the
 * same reading of the trimmed text. Never throws.
 */
const namesModel = (model: string | undefined): boolean =>
	model !== undefined && model.toLowerCase() !== NO_MODEL_VALUE;

/**
 * Tells whether the plugin passes the spawn through without a skip reason: it
 * names a model, uses another runtime or an invalid agent, is visible, forks the
 * context, opens a session or starts a thread. Claude Code passes these calls
 * through, and so does the plugin. Never throws.
 */
function passesSilently(spawn: SpawnRequest): boolean {
	return (
		namesModel(spawn.model) ||
		spawn.runtime === "other" ||
		spawn.agent.kind === "invalid" ||
		spawn.visible ||
		spawn.context === "fork" ||
		spawn.mode === "session" ||
		spawn.thread
	);
}

/**
 * Returns why a spawn of another agent is skipped: the config is unreadable, the
 * config lacks the agent, or the agent sets its own model. Returns undefined
 * when the spawn may route. Never throws.
 */
function otherAgentSkip(id: string, { config }: GateInput): string | undefined {
	if (config === undefined) return agentDiscoveryFailed(id);
	const entry = findAgent(config, id);
	if (entry === undefined) return agentUnknown(id);
	return isSet(at(entry, "model")) ? setsOwnModel(id) : undefined;
}

/**
 * Tells whether the user already set a subagent model, for the target agent or
 * in the defaults. Never throws.
 */
function subagentModelSet(input: GateInput, target: string | undefined) {
	return (
		isSet(agentField(input.config, target, "subagents", "model")) ||
		isSet(at(input.config, "agents", "defaults", "subagents", "model"))
	);
}

/**
 * Returns whether the plugin keeps the effort or sets it. The effort stays when
 * the spawn sets thinking, when the defaults set it, or under core scope when
 * the requester sets it. The first match decides. Under extended the requester's
 * or target's own value is replaced, which is the ladder effort too. Never
 * throws.
 */
function effortRule(input: GateInput, { scope }: Settings): EffortRule {
	const { spawn, config, requester } = input;
	if (spawn.thinking !== undefined)
		return { kind: "keep", label: CALLER_EFFORT };
	const global = at(config, "agents", "defaults", "subagents", "thinking");
	const requesterThinking = agentField(
		config,
		requester,
		"subagents",
		"thinking",
	);
	const kept = isSet(global) || (scope === "core" && isSet(requesterThinking));
	return kept ? { kind: "keep", label: CONFIG_EFFORT } : { kind: "set" };
}

/**
 * Returns the role text built from the target agent's description, or `blank`
 * when the description is blank. A blank description gives the role of an agent
 * with none: the harness default for the requester, else the neutral line. Never
 * throws.
 */
function roleOf(input: GateInput, target: string | undefined, blank: string) {
	const description = agentField(input.config, target, "description");
	return nonEmpty(description) === undefined ? blank : roleText(description);
}

/**
 * Returns the agent a spawn names, or undefined when it names none. A collector
 * without an agent id names the default agent of OpenClaw's swarm. As OpenClaw's
 * `resolveSwarmConfig` (src/agents/subagents/swarm/swarm-config.ts) merges it,
 * the requester's own key wins over the top-level one, even when blank. Never
 * throws.
 */
function namedAgent(input: GateInput): string | undefined {
	const { spawn, config, requester } = input;
	if (spawn.agent.kind === "id") return spawn.agent.id;
	if (!spawn.collect) return undefined;
	const path = ["tools", "swarm", "defaultAgentId"];
	const own = agentField(config, requester, ...path);
	return nonEmpty(own === undefined ? at(config, ...path) : own);
}

/**
 * Returns the gate outcome of a spawn: pass for a spawn without a task or one
 * that passes silently, skip with a reason, or route with its target, role,
 * effort rule, task and description. The first failing check decides. A setting
 * that is not valid skips before the key check, because no key is looked up
 * for it.
 * Never throws. Order: plugins/model-router-openclaw/README.md#which-spawns-are-routed.
 * Change both.
 */
export function gateSpawn(input: GateInput): Gate {
	const { spawn, requester, chosen, config } = input;
	const { task } = spawn;
	if (task === undefined || passesSilently(spawn)) return PASS;
	const named = namedAgent(input);
	// "The spawn of the requesting agent itself": no agent named, or the requester's own id.
	const isRequesterSpawn =
		named === undefined ||
		(requester !== undefined && sameAgent(named, requester));
	const target = isRequesterSpawn ? requester : named;
	if ("skipped" in chosen) return skip(chosen.skipped);
	if (!input.hasKey) return skip(KEY_UNSET);
	if (!isRequesterSpawn && chosen.scope === "core")
		return skip(outsideCoreScope(named));
	if (subagentModelSet(input, target)) return skip(SUBAGENT_MODEL_SET);
	if (!isRequesterSpawn) {
		const reason = otherAgentSkip(named, input);
		if (reason !== undefined) return skip(reason);
	}
	// Without the config the user's own subagent model and effort cannot be checked.
	if (config === undefined) return skip(UNREADABLE);
	return {
		outcome: "route",
		target,
		role: roleOf(input, target, isRequesterSpawn ? FIXED_ROLE : NO_DESCRIPTION),
		effort: effortRule(input, chosen),
		chosen,
		task,
		description: spawn.description,
	};
}
