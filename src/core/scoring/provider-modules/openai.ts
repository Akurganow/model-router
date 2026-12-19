import { OPENAI_DECISIONS } from "#core/scoring/formats/openai-decisions.ts";
import { OPENROUTER_DECISIONS } from "#core/scoring/formats/openrouter-decisions.ts";
import {
	BEARER,
	type Endpoint,
	type ProviderModule,
} from "#core/scoring/provider-module.ts";

// Each US-only endpoint below differs from the endpoint of its ordinary host in the address alone.
const DIRECT: Endpoint = {
	url: "https://api.openai.com/v1/decisions",
	format: OPENAI_DECISIONS,
	model: "gpt-6-luna",
	keyHeader: BEARER,
};
const OPENROUTER: Endpoint = {
	url: "https://openrouter.ai/api/alpha/decisions",
	format: OPENROUTER_DECISIONS,
	model: "openai/gpt-6-luna-decisions",
	keyHeader: BEARER,
};

export const openai: ProviderModule = {
	vendor: "openai",
	openrouterRoute: "decisions",
	openrouterNames: { "gpt-6-luna": "openai/gpt-6-luna-decisions" },
	paths: {
		direct: DIRECT,
		openrouter: OPENROUTER,
		"direct-us": { ...DIRECT, url: "https://us.api.openai.com/v1/decisions" },
		"openrouter-us": {
			...OPENROUTER,
			url: "https://us.openrouter.ai/api/v1/decisions",
		},
	},
};
