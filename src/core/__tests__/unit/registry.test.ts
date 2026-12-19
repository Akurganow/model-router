/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Attempt } from "#core/providers/provider.ts";
import { PROVIDERS } from "#core/providers/provider.ts";
import {
	endpointOf,
	MODULES,
	modelOf,
} from "#core/scoring/provider-registry.ts";

const attemptOf = (provider: string, path: string): Attempt =>
	({ provider, path, holder: "typesafe", key: "test-key" }) as Attempt;

test("endpointOf gives undefined for an inherited name and for an unknown provider or path", () => {
	for (const name of ["toString", "other"]) {
		assert.equal(endpointOf(attemptOf(name, "direct")), undefined, name);
		assert.equal(endpointOf(attemptOf("typesafe", name)), undefined, name);
	}
});

test("modelOf gives the default of the path when no name is stored", () => {
	assert.equal(modelOf("typesafe", "direct", undefined), "jev-1.16.0");
	assert.equal(
		modelOf("typesafe", "openrouter", undefined),
		"typesafe/jev-1.16",
	);
	assert.equal(modelOf("openai", "direct", undefined), "gpt-6-luna");
	assert.equal(
		modelOf("openai", "openrouter", undefined),
		"openai/gpt-6-luna-decisions",
	);
	assert.equal(modelOf("google", "direct", undefined), "gemini-decision-1");
	assert.equal(
		modelOf("google", "openrouter", undefined),
		"google/gemini-decision-1",
	);
});

test("modelOf gives a stored name as written on the direct path", () => {
	assert.equal(modelOf("typesafe", "direct", "jev-1.14.0"), "jev-1.14.0");
	assert.equal(modelOf("openai", "direct", "gpt-7-sol"), "gpt-7-sol");
	assert.equal(modelOf("openai", "direct", "toString"), "toString");
	assert.equal(
		modelOf("perplexity", "direct", "pplx-decider-flash-latest"),
		"pplx-decider-flash-latest",
	);
});

test("modelOf gives the slug of a name in the table on the OpenRouter path", () => {
	assert.equal(modelOf("typesafe", "openrouter", "jev-preview"), "jev-preview");
	assert.equal(
		modelOf("typesafe", "openrouter", "jev-1.14.0"),
		"typesafe/jev-1.14",
	);
	assert.equal(
		modelOf("openai", "openrouter", "gpt-6-luna"),
		"openai/gpt-6-luna-decisions",
	);
	assert.equal(
		modelOf("google", "openrouter", "gemini-decision-1"),
		"google/gemini-decision-1",
	);
	assert.equal(
		modelOf("perplexity", "openrouter", "pplx-decider-flash-latest"),
		"perplexity/pplx-decider-flash-v1.3:free",
	);
});

test("modelOf sends a name outside the table as written on the System One route and with its vendor on a Decisions route", () => {
	assert.equal(modelOf("typesafe", "openrouter", "jev-2"), "jev-2");
	assert.equal(
		modelOf("openai", "openrouter", "gpt-7-sol"),
		"openai/gpt-7-sol",
	);
	assert.equal(
		modelOf("google", "openrouter", "gemini-decision-2"),
		"google/gemini-decision-2",
	);
	assert.equal(
		modelOf("perplexity", "openrouter", "pplx-decider-v9"),
		"perplexity/pplx-decider-v9",
	);
});

test("modelOf takes an inherited name for a name outside the table", () => {
	assert.equal(modelOf("openai", "openrouter", "toString"), "openai/toString");
	assert.equal(modelOf("typesafe", "openrouter", "constructor"), "constructor");
});

test("endpointOf carries the model that the attempt's stored name translates to", () => {
	const attempt = {
		...attemptOf("openai", "openrouter"),
		storedModel: "gpt-7-sol",
	} as Attempt;
	assert.equal(endpointOf(attempt)?.model, "openai/gpt-7-sol");
	assert.equal(endpointOf(attemptOf("openai", "direct"))?.model, "gpt-6-luna");
});

test("every slug that holds a slash starts with its module's vendor", () => {
	for (const provider of PROVIDERS) {
		const { vendor, openrouterNames, paths } = MODULES[provider];
		for (const slug of [
			...Object.values(openrouterNames),
			paths.openrouter.model,
		]) {
			if (slug.includes("/"))
				assert.match(slug, new RegExp(`^~?${vendor}/`), `${provider}: ${slug}`);
		}
	}
});

test("every slug on a Decisions route holds a slash", () => {
	for (const provider of PROVIDERS) {
		const { openrouterRoute, openrouterNames, paths } = MODULES[provider];
		if (openrouterRoute === "decisions")
			for (const slug of [
				...Object.values(openrouterNames),
				paths.openrouter.model,
			])
				assert.ok(slug.includes("/"), `${provider}: ${slug}`);
	}
});

test("the model a module defaults to on the direct path maps to its OpenRouter default", () => {
	for (const provider of PROVIDERS)
		assert.equal(
			modelOf(provider, "openrouter", MODULES[provider].paths.direct.model),
			modelOf(provider, "openrouter", undefined),
			provider,
		);
});

test("endpointOf gives undefined on the provider's US path for a provider with no US-only address", () => {
	assert.equal(endpointOf(attemptOf("google", "direct-us")), undefined);
	assert.equal(endpointOf(attemptOf("perplexity", "direct-us")), undefined);
});

test("endpointOf gives each US endpoint its address", () => {
	const rows: [provider: string, path: string, url: string][] = [
		["typesafe", "direct-us", "https://api.us.typesafe.ai/v1/systemone"],
		["openai", "direct-us", "https://us.api.openai.com/v1/decisions"],
		["typesafe", "openrouter-us", "https://us.openrouter.ai/api/v1/systemone"],
		["openai", "openrouter-us", "https://us.openrouter.ai/api/v1/decisions"],
		["google", "openrouter-us", "https://us.openrouter.ai/api/v1/decisions"],
		[
			"perplexity",
			"openrouter-us",
			"https://us.openrouter.ai/api/v1/decisions",
		],
	];
	for (const [provider, path, url] of rows)
		assert.equal(
			endpointOf(attemptOf(provider, path))?.url,
			url,
			provider + path,
		);
});

test("a US endpoint differs from the endpoint of its path without -us in the address only", () => {
	for (const provider of PROVIDERS) {
		const { paths } = MODULES[provider];
		for (const [us, plain] of [
			["direct-us", "direct"],
			["openrouter-us", "openrouter"],
		] as const) {
			const endpoint = paths[us];
			if (endpoint === undefined) continue;
			assert.deepEqual(
				{ ...endpoint, url: "" },
				{ ...paths[plain], url: "" },
				`${provider} ${us}`,
			);
		}
	}
});

test("modelOf gives a stored name as written on the provider's US path and translated on OpenRouter's", () => {
	const named = (provider: string, path: string, storedModel: string) =>
		endpointOf({ ...attemptOf(provider, path), storedModel } as Attempt)?.model;
	assert.equal(named("typesafe", "direct-us", "jev-1.14.0"), "jev-1.14.0");
	assert.equal(named("openai", "direct-us", "gpt-7-sol"), "gpt-7-sol");
	assert.equal(
		modelOf("typesafe", "openrouter-us", "jev-1.14.0"),
		"typesafe/jev-1.14",
	);
	assert.equal(
		modelOf("openai", "openrouter-us", "gpt-6-luna"),
		"openai/gpt-6-luna-decisions",
	);
	assert.equal(
		modelOf("google", "openrouter-us", "gemini-decision-2"),
		"google/gemini-decision-2",
	);
	assert.equal(
		modelOf("perplexity", "openrouter-us", undefined),
		"perplexity/pplx-decider-v1.3:free",
	);
});
