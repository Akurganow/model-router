import type { Effort } from "#core/decision/ladder.ts";
import { routedLine } from "#core/output/line.ts";
import { CALLER_EFFORT, CONFIG_EFFORT } from "#core/output/reasons.ts";
import type { Level } from "#core/parts/part.ts";
import { isRecord } from "#utils/guards.ts";
import { type Facts, ROLE_MARK } from "./items.ts";

// A slot with no model keeps the agent's model, so a spawn with no model patterns leaves nothing to put a level on.
const NO_PATTERNS = "no model patterns";

// The selectors omp reads as a thinking level after a pattern's last colon; a prefix must name one of them only.
// Source: docs/harnesses.md#omp-thinking-levels.
const SELECTORS = [
	"inherit",
	"off",
	"minimal",
	"low",
	"medium",
	"high",
	"xhigh",
	"max",
	"persistent",
] as const;
const AUTO = "auto";
const MIN_PREFIX = 2;
// The ceilings omp takes in `task.maxEffort` and `task.maxEffortByModel`, weakest first. A ceiling below `low` leaves the ladder no level.
const CEILINGS = ["minimal", "low", "medium", "high", "xhigh", "max"] as const;
const LOWEST = CEILINGS.indexOf("low");

// omp reads an effort by its full name, or by a prefix of two characters or more that names one value only.
function named<T extends string>(
	values: readonly T[],
	text: string,
): T | undefined {
	if (text.length < MIN_PREFIX) return undefined;
	const found = values.filter((value) => value.startsWith(text));
	return found.length === 1 ? found[0] : undefined;
}

/**
 * Returns true when omp reads the text after a pattern's last colon as a
 * thinking level: a full selector name, `auto`, or a prefix of two characters
 * or more that names one selector only. A colon that is part of a model id,
 * such as `:free` or `:8b`, names no level. Never throws.
 */
export function carriesLevel(pattern: string): boolean {
	const colon = pattern.lastIndexOf(":");
	if (colon < 0) return false;
	const suffix = pattern.slice(colon + 1);
	return suffix === AUTO || named(SELECTORS, suffix) !== undefined;
}

// omp splits a role value on commas, as normalizeModelPatternList does.
const patternsOf = (value: unknown): string[] =>
	(typeof value === "string" ? [value] : Array.isArray(value) ? value : [])
		.filter((v): v is string => typeof v === "string")
		.flatMap((v) => v.split(","))
		.map((v) => v.trim())
		.filter((v) => v !== "");

/**
 * Returns true when the role's configured value, or a role it names with `@`,
 * carries a thinking level. A role named twice counts once. Never throws.
 */
function roleCarriesLevel(
	role: string,
	roles: Readonly<Record<string, unknown>>,
	seen = new Set<string>(),
): boolean {
	if (seen.has(role) || !Object.hasOwn(roles, role)) return false;
	seen.add(role);
	return patternsOf(roles[role]).some(
		(pattern) =>
			carriesLevel(pattern) ||
			(pattern.startsWith(ROLE_MARK) &&
				roleCarriesLevel(pattern.slice(ROLE_MARK.length), roles, seen)),
	);
}

/**
 * Returns the effort under a ceiling the user set for all models or for one:
 * the effort itself when the ceiling is unset or at or above it, the ceiling
 * when it is lower, and undefined when the ceiling is below `low` or not one of
 * omp's values. Never throws.
 */
export function capped(effort: Effort, ceiling: unknown): Effort | undefined {
	if (ceiling === undefined) return effort;
	const top = (CEILINGS as readonly unknown[]).indexOf(ceiling);
	if (top < LOWEST) return undefined;
	return CEILINGS.indexOf(effort) <= top ? effort : (CEILINGS[top] as Effort);
}

/**
 * Returns the ceiling `task.maxEffortByModel` sets for a `provider/id`, by
 * omp's rule: the longest key the name holds, in any letter case, among the
 * entries whose value omp defines. Returns undefined when there is none. Null,
 * a read that failed, is returned as it is, so that `capped` sets no effort.
 * Never throws.
 */
function modelCeiling(caps: unknown, model: string | undefined): unknown {
	if (!isRecord(caps)) return caps;
	return Object.entries(caps)
		.map(([key, value]) => ({
			key: key.toLowerCase(),
			ceiling: named(CEILINGS, String(value)),
		}))
		.filter(({ key, ceiling }) => ceiling && model?.toLowerCase().includes(key))
		.sort((a, b) => b.key.length - a.key.length)[0]?.ceiling;
}

// A level set on the spawn, or the label of the effort the plugin leaves in place.
type EffortPlan = { readonly set: Effort } | { readonly kept: string };

// What a decision holds until its spawn. The spawn reads the slot's model again, so a stale role cannot reach omp.
export type Routed = {
	readonly level: Level;
	readonly ladder: Effort;
	// Whether the item named an effort. omp applies it only while `task.enableEffort` is on, read when the plan is made.
	readonly itemEffort: boolean;
	readonly probabilities: string;
	readonly suffix: string;
};

type EffortFacts = Pick<
	Facts,
	"roles" | "maxEffort" | "modelCaps" | "effortEnabled" | "modelOf"
>;

/**
 * Returns the effort to set on a spawn, or the label of the one that stays.
 * The model is the picked slot's role, or undefined when the slot has none.
 * The item's own effort stays first while omp applies it, then a level on the
 * role, then, with no role, a level on a pattern the spawn carries, then a
 * ceiling below `low`, for all models or for the one that runs. A role
 * replaces the patterns, so their levels do not count there. No role and no
 * patterns set nothing. Patterns are undefined before the spawn. Never throws.
 */
export function planEffort(
	{ ladder, itemEffort }: Routed,
	model: string | undefined,
	{ roles, maxEffort, modelCaps, effortEnabled, modelOf }: EffortFacts,
	patterns?: readonly string[],
): EffortPlan {
	if (itemEffort && effortEnabled) return { kept: CALLER_EFFORT };
	if (
		model !== undefined &&
		roleCarriesLevel(model.slice(ROLE_MARK.length), roles)
	)
		return { kept: CONFIG_EFFORT };
	if (model === undefined && patterns?.some(carriesLevel))
		return { kept: CONFIG_EFFORT };
	const specs = model === undefined ? (patterns ?? []) : [model];
	const running = specs.map(modelOf).find(Boolean);
	const general = capped(ladder, maxEffort);
	const effort = general && capped(general, modelCeiling(modelCaps, running));
	if (effort === undefined) return { kept: CONFIG_EFFORT };
	if (model === undefined && patterns?.length === 0)
		return { kept: NO_PATTERNS };
	return { set: effort };
}

export const lineFor = (
	routed: Routed,
	target: string,
	plan: EffortPlan,
): string =>
	routedLine({
		level: routed.level,
		target,
		effort: "set" in plan ? plan.set : plan.kept,
		probabilities: routed.probabilities,
		suffix: routed.suffix,
	});

/**
 * Returns the model to return from the spawn hook: the role with the effort as
 * a suffix, the role alone when the effort stays, each pattern with the
 * suffix when the slot has no role, and undefined when that sets nothing.
 * Never throws.
 */
export function modelFor(
	model: string | undefined,
	plan: EffortPlan,
	patterns: readonly string[],
): string | string[] | undefined {
	if (model !== undefined)
		return "set" in plan ? `${model}:${plan.set}` : model;
	return "set" in plan ? patterns.map((p) => `${p}:${plan.set}`) : undefined;
}
