import { OPENAI_DECISIONS } from "#core/scoring/formats/openai-decisions.ts";
import { OPENROUTER_DECISIONS } from "#core/scoring/formats/openrouter-decisions.ts";
import { BEARER, type ProviderModule } from "#core/scoring/provider-module.ts";

export const openai: ProviderModule = {
	vendor: "openai",
	openrouterRoute: "decisions",
	openrouterNames: { "gpt-6-luna": "openai/gpt-6-luna-decisions" },
	paths: {
		direct: {
			url: "https://api.openai.com/v1/decisions",
			format: OPENAI_DECISIONS,
			model: "gpt-6-luna",
			keyHeader: BEARER,
		},
		openrouter: {
			url: "https://openrouter.ai/api/alpha/decisions",
			format: OPENROUTER_DECISIONS,
			model: "openai/gpt-6-luna-decisions",
			keyHeader: BEARER,
		},
	},
};
