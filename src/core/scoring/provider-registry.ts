import type { Attempt, Path, Provider } from "#core/providers/provider.ts";
import type { Endpoint, ProviderModule } from "./provider-module.ts";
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

/**
 * Returns the model name the provider's endpoint for the path takes, for a name the user stored. No name
 * gives the path's default. The direct path takes the name as written. The OpenRouter path takes the
 * module's slug for a known name, and for any other name what the module's route takes.
 */
export function modelOf(
	provider: Provider,
	path: Path,
	stored: string | undefined,
): string {
	const providerModule = MODULES[provider];
	if (stored === undefined) return providerModule.paths[path].model;
	if (path === "direct") return stored;
	if (Object.hasOwn(providerModule.openrouterNames, stored))
		return providerModule.openrouterNames[stored] ?? stored;
	return providerModule.openrouterRoute === "system-one"
		? stored
		: `${providerModule.vendor}/${stored}`;
}

/**
 * Returns the endpoint of the attempt's provider and path, with the model name the attempt's stored
 * name translates to, and undefined for a provider or a path the modules do not hold, an inherited
 * name such as toString included.
 */
export function endpointOf(attempt: Attempt): Endpoint | undefined {
	if (!Object.hasOwn(MODULES, attempt.provider)) return undefined;
	const { paths } = MODULES[attempt.provider];
	if (!Object.hasOwn(paths, attempt.path)) return undefined;
	return {
		...paths[attempt.path],
		model: modelOf(attempt.provider, attempt.path, attempt.storedModel),
	};
}
