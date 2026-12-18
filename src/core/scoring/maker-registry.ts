import {
	type Attempt,
	type Maker,
	PATH_RULES,
	type Path,
} from "#core/providers/provider.ts";
import type {
	Endpoint,
	MakerModule,
	OwnUsPath,
	SharedPath,
} from "./maker-module.ts";
import { google } from "./makers/google.ts";
import { openai } from "./makers/openai.ts";
import { perplexity } from "./makers/perplexity.ts";
import { typesafe } from "./makers/typesafe.ts";

// A maker in `MAKERS` with no module, or a module with no maker, fails the type check.
export const MODULES: Readonly<Record<Maker, MakerModule>> = {
	typesafe,
	openai,
	google,
	perplexity,
};

// The name the path takes for a name the user stored: as written where the path's rule says so,
// else the module's slug for a known name, and for any other name what the module's route takes.
function nameOn(made: MakerModule, path: Path, stored: string): string {
	if (PATH_RULES[path].names === "as-written") return stored;
	if (Object.hasOwn(made.openrouterNames, stored))
		return made.openrouterNames[stored] ?? stored;
	return made.openrouterRoute === "system-one"
		? stored
		: `${made.vendor}/${stored}`;
}

/**
 * Returns the model name the maker's endpoint for the path takes, for a name the user stored. No name
 * gives the path's default. A path of the maker's own API takes the name as written. A path of
 * OpenRouter takes the module's slug for a known name, and for any other name what the module's route takes.
 */
export function modelOf(
	maker: Maker,
	path: SharedPath,
	stored: string | undefined,
): string {
	const made = MODULES[maker];
	return stored === undefined
		? made.paths[path].model
		: nameOn(made, path, stored);
}

/** Returns whether the maker has an address on its own US-only path. */
export const hasOwnUsAddress = (maker: Maker): boolean =>
	MODULES[maker].paths["direct-us" satisfies OwnUsPath] !== undefined;

/**
 * Returns the endpoint of the attempt's maker and path, with the model name the attempt's stored
 * name translates to, and undefined for a maker or a path the modules do not hold, an inherited
 * name such as toString included.
 */
export function endpointOf(attempt: Attempt): Endpoint | undefined {
	if (!Object.hasOwn(MODULES, attempt.maker)) return undefined;
	const made = MODULES[attempt.maker];
	if (!Object.hasOwn(made.paths, attempt.path)) return undefined;
	const endpoint = made.paths[attempt.path];
	if (endpoint === undefined) return undefined;
	const { storedModel } = attempt;
	return storedModel === undefined
		? endpoint
		: { ...endpoint, model: nameOn(made, attempt.path, storedModel) };
}
