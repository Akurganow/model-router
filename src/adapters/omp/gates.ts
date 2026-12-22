import {
	type Slot,
	type SlotModel,
	slotRecord,
	slotState,
} from "#core/decision/slots.ts";
import { type Stored, settingsOf } from "#core/options/settings.ts";
import { KEY_UNSET, UNREADABLE } from "#core/output/reasons.ts";
import type { Attempt } from "#core/providers/provider.ts";
import {
	type Facts,
	ROLE_MARK,
	type Spawning,
	spawnCheck,
	TASK,
} from "./items.ts";
import { findAttempts, readConfig, readSettings } from "./settings.ts";
import type { Context, OmpImports, Pi } from "./types.ts";

// The omp model role that holds each slot's model.
const ROLE_NAMES = { small: "smol", middle: "midl", large: "slow" } as const;

export type Batch = {
	readonly attempts: readonly Attempt[];
	readonly facts: Facts;
};
type Closed = { readonly closed: string };

// A spawn is judged like a batch item, for its own agent. Its effort needs the facts read again.
export async function checkGates(
	omp: OmpImports,
	pi: Pi,
	ctx: Context,
	spawning: Spawning = { agent: TASK },
): Promise<Batch | Closed> {
	const batch = await openBatch(omp, pi, ctx, await readSettings(omp, ctx.cwd));
	if ("closed" in batch) return batch;
	const reason = spawnCheck(spawning, batch.facts);
	return reason === undefined ? batch : { closed: reason };
}

/**
 * Returns the attempts and the facts for the whole batch, or a closed reason
 * when a gate shuts it: unreadable settings, a setting that is not valid, an
 * unset key or an unreadable config. Each gate fails closed, and the keys are the cheapest check. What
 * each item needs to be judged comes back as facts, read once. Never throws.
 */
export async function openBatch(
	omp: OmpImports,
	pi: Pi,
	ctx: Context,
	stored: Stored | undefined,
): Promise<Batch | Closed> {
	if (stored === undefined) return { closed: UNREADABLE };
	const settings = settingsOf(stored);
	if ("skipped" in settings) return { closed: settings.skipped };
	const attempts = await findAttempts(ctx, settings);
	if (attempts.length === 0) return { closed: KEY_UNSET };
	const config = readConfig(omp.lookup, pi.pi.settings);
	if (config === undefined) return { closed: UNREADABLE };
	const agents = await discover(pi, ctx);
	const models = slotRecord((slot) => slotModel(ctx, slot));
	const modelOf = (spec: string) => resolved(ctx, spec);
	return {
		attempts,
		facts: { ...config, scope: settings.scope, agents, models, modelOf },
	};
}

/**
 * Returns the state of a slot's role: set when omp has a model for the role,
 * unset when it has none. omp finds a model for `smol` and `slow` by itself,
 * and for `midl` only when modelRoles names it. A role omp has no model for
 * would fail the child with `No model selected.` Never throws.
 * Source: docs/harnesses.md#omp-model-roles.
 */
export function slotModel(ctx: Context, slot: Slot): SlotModel {
	const role = ROLE_MARK + ROLE_NAMES[slot];
	return slotState(resolved(ctx, role) === undefined ? undefined : role);
}

function resolved(ctx: Context, spec: string): string | undefined {
	try {
		const model = ctx.models.resolve(spec);
		return model && `${model.provider}/${model.id}`;
	} catch {
		return undefined;
	}
}

async function discover(pi: Pi, ctx: Context): Promise<Facts["agents"]> {
	try {
		return (await pi.pi.discoverAgents(ctx.cwd)).agents;
	} catch {
		return undefined;
	}
}
