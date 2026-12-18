import type { Path } from "#core/providers/provider.ts";
import type { Format } from "#core/scoring/formats/format.ts";

export type KeyHeader = { readonly name: string; readonly prefix: string };
export type Endpoint = {
	readonly url: string;
	readonly format: Format;
	// The model name this endpoint takes.
	readonly model: string;
	readonly keyHeader: KeyHeader;
};

// The path that only some providers have an address for: the provider's own US-only host.
export type OwnUsPath = "direct-us";
// The paths every provider has an endpoint on.
export type SharedPath = Exclude<Path, OwnUsPath>;

// A provider's module: its endpoint on each path, and what the registry needs to translate a model name
// the user stored into the name each path takes. A provider that documents no US-only host of its
// own has no endpoint on that path.
export type ProviderModule = {
	readonly paths: Readonly<Record<SharedPath, Endpoint>> &
		Readonly<Partial<Record<OwnUsPath, Endpoint>>>;
	// The company that OpenRouter names in this provider's slugs.
	readonly vendor: string;
	// How OpenRouter's route for this provider takes a name outside `openrouterNames`: "system-one" takes
	// it as written, because that route maps bare names itself; "decisions" takes it as `vendor/name`.
	readonly openrouterRoute: "system-one" | "decisions";
	// The OpenRouter slug of each known name.
	readonly openrouterNames: Readonly<Record<string, string>>;
};

export const BEARER: KeyHeader = { name: "Authorization", prefix: "Bearer " };
