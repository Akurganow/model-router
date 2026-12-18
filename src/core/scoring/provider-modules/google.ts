import { GEMINI_DECISIONS } from "#core/scoring/formats/gemini-decisions.ts";
import { OPENROUTER_DECISIONS } from "#core/scoring/formats/openrouter-decisions.ts";
import {
	BEARER,
	type Endpoint,
	type KeyHeader,
	type ProviderModule,
} from "#core/scoring/provider-module.ts";

const GOOGLE_KEY: KeyHeader = { name: "x-goog-api-key", prefix: "" };

// Each US-only endpoint below differs from the endpoint of its ordinary host in the address alone.
const DIRECT: Endpoint = {
	url: "https://generativelanguage.googleapis.com/v1beta/decisions",
	format: GEMINI_DECISIONS,
	model: "gemini-decision-1",
	keyHeader: GOOGLE_KEY,
};
const OPENROUTER: Endpoint = {
	url: "https://openrouter.ai/api/alpha/decisions",
	format: OPENROUTER_DECISIONS,
	model: "google/gemini-decision-1",
	keyHeader: BEARER,
};

export const google: ProviderModule = {
	vendor: "google",
	openrouterRoute: "decisions",
	openrouterNames: { "gemini-decision-1": "google/gemini-decision-1" },
	paths: {
		direct: DIRECT,
		openrouter: OPENROUTER,
		"openrouter-us": {
			...OPENROUTER,
			url: "https://us.openrouter.ai/api/v1/decisions",
		},
	},
};
