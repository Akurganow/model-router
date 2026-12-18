import {
	type Attempt,
	PATH_RULES,
	type Path,
	type Provider,
} from "#core/providers/provider.ts";
import type {
	Endpoint,
	OwnUsPath,
	ProviderModule,
	SharedPath,
} from "./provider-module.ts";
import { google } from "./provider-modules/google.ts";
import { openai } from "./provider-modules/openai.ts";
import { perplexity } from "./provider-modules/perplexity.ts";
import { typesafe } from "./provider-modules/typesafe.ts";

// A provider in `PROVIDERS` with no module, or a module with no provider, fails the type check.
export const MODULES: Readonly<Record<Provider, ProviderModule>> = {
	typesafe,
	openai,
	google,
	perplexity,
};

// The name the path takes for a name the user stored: as written where the path's rule says so,
// else the module's slug for a known name, and for any other name what the module's route takes.
function nameOn(
	providerModule: ProviderModule,
	path: Path,
	stored: string,
): string {
	if (PATH_RULES[path].names === "as-written") return stored;
	if (Object.hasOwn(providerModule.openrouterNames, stored))
		return providerModule.openrouterNames[stored] ?? stored;
	return providerModule.openrouterRoute === "system-one"
		? stored
		: `${providerModule.vendor}/${stored}`;
}

/**
 * Returns the model name the provider's endpoint for the path takes, for a name the user stored. No name
 * gives the path's default. A path of the provider's own API takes the name as written. A path of
 * OpenRouter takes the module's slug for a known name, and for any other name what the module's route takes.
 */
export function modelOf(
	provider: Provider,
	path: SharedPath,
	stored: string | undefined,
): string {
	const providerModule = MODULES[provider];
	return stored === undefined
		? providerModule.paths[path].model
		: nameOn(providerModule, path, stored);
}

/** Returns whether the provider has an address on its own US-only path. */
export const hasOwnUsAddress = (provider: Provider): boolean =>
	MODULES[provider].paths["direct-us" satisfies OwnUsPath] !== undefined;

/**
 * Returns the endpoint of the attempt's provider and path, with the model name the attempt's stored
 * name translates to, and undefined for a provider or a path the modules do not hold, an inherited
 * name such as toString included.
 */
export function endpointOf(attempt: Attempt): Endpoint | undefined {
	if (!Object.hasOwn(MODULES, attempt.provider)) return undefined;
	const providerModule = MODULES[attempt.provider];
	if (!Object.hasOwn(providerModule.paths, attempt.path)) return undefined;
	const endpoint = providerModule.paths[attempt.path];
	if (endpoint === undefined) return undefined;
	const { storedModel } = attempt;
	return storedModel === undefined
		? endpoint
		: { ...endpoint, model: nameOn(providerModule, attempt.path, storedModel) };
}
