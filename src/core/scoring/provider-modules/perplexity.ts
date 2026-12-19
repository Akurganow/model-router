import { OPENROUTER_DECISIONS } from "#core/scoring/formats/openrouter-decisions.ts";
import { SYSTEM_ONE } from "#core/scoring/formats/system-one.ts";
import {
	BEARER,
	type Endpoint,
	type ProviderModule,
} from "#core/scoring/provider-module.ts";

// Each US-only endpoint below differs from the endpoint of its ordinary host in the address alone.
const DIRECT: Endpoint = {
	url: "https://api.perplexity.ai/v1/decisions",
	format: SYSTEM_ONE,
	model: "pplx-decider-latest",
	keyHeader: BEARER,
};
const OPENROUTER: Endpoint = {
	url: "https://openrouter.ai/api/alpha/decisions",
	format: OPENROUTER_DECISIONS,
	model: "perplexity/pplx-decider-v1.3:free",
	keyHeader: BEARER,
};

export const perplexity: ProviderModule = {
	vendor: "perplexity",
	openrouterRoute: "decisions",
	// The aliases and the paid v1.3 slugs have no OpenRouter endpoint, so the aliases and the v1.3 ids map to the `:free` slugs.
	openrouterNames: {
		"pplx-decider-latest": "perplexity/pplx-decider-v1.3:free",
		"pplx-decider-v1.3": "perplexity/pplx-decider-v1.3:free",
		"pplx-decider-flash-latest": "perplexity/pplx-decider-flash-v1.3:free",
		"pplx-decider-flash-v1.3": "perplexity/pplx-decider-flash-v1.3:free",
		"pplx-decider-v1.2": "perplexity/pplx-decider-v1.2",
		"pplx-decider-flash-v1.2": "perplexity/pplx-decider-flash-v1.2",
	},
	paths: {
		direct: DIRECT,
		openrouter: OPENROUTER,
		"openrouter-us": {
			...OPENROUTER,
			url: "https://us.openrouter.ai/api/v1/decisions",
		},
	},
};
