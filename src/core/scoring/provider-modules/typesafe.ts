import { SYSTEM_ONE } from "#core/scoring/formats/system-one.ts";
import {
	BEARER,
	type Endpoint,
	type ProviderModule,
} from "#core/scoring/provider-module.ts";

// Each US-only endpoint below differs from the endpoint of its ordinary host in the address alone.
const DIRECT: Endpoint = {
	url: "https://api.typesafe.ai/v1/systemone",
	format: SYSTEM_ONE,
	model: "jev-1.16.0",
	keyHeader: BEARER,
};
const OPENROUTER: Endpoint = {
	url: "https://openrouter.ai/api/v1/systemone",
	format: SYSTEM_ONE,
	model: "typesafe/jev-1.16",
	keyHeader: BEARER,
};

export const typesafe: ProviderModule = {
	vendor: "typesafe",
	openrouterRoute: "system-one",
	// Every known name has an entry, and OpenRouter's System One route maps these aliases itself.
	openrouterNames: {
		"jev-1.16.0": "typesafe/jev-1.16",
		"jev-latest": "jev-latest",
		"jev-preview": "jev-preview",
		"jev-1.14.0": "typesafe/jev-1.14",
		"jev-1.13.0": "typesafe/jev-1.13",
	},
	paths: {
		direct: DIRECT,
		openrouter: OPENROUTER,
		"direct-us": { ...DIRECT, url: "https://api.us.typesafe.ai/v1/systemone" },
		"openrouter-us": {
			...OPENROUTER,
			url: "https://us.openrouter.ai/api/v1/systemone",
		},
	},
};
