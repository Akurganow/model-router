import assert from "node:assert/strict";
import { test } from "node:test";
import {
	ASKING,
	STATE,
	SURE,
	TIER,
} from "#core/__tests__/support/format-inputs.ts";
import type { Part } from "#core/parts/part.ts";
import { work } from "#core/parts/work.ts";
import { SYSTEM_ONE } from "#core/scoring/formats/system-one.ts";

const dist = (p: Record<string, unknown>) => ({
	type: "score",
	score: 0,
	confidence: 0.9,
	legend: {},
	probabilities: p,
});

const answers = (
	tierP: Record<string, unknown>,
	workP: Record<string, unknown> = { "0": 0.2, "1": 0.6, "2": 0.2 },
) => ({ tier: dist(tierP), work: dist(workP) });

const read = (parts: readonly Part[], reply: unknown) =>
	SYSTEM_ONE.read(parts, JSON.stringify({ answers: reply }));

const BAD_REPLY = { failure: "malformed" };

test("a missing, empty or non-score answer is a bad reply", () => {
	const tierP = dist({ "0": 1, "1": 0, "2": 0 });
	const bodies = [
		{ tier: tierP },
		{ tier: tierP, work: { type: "score", probabilities: null } },
		{
			tier: tierP,
			work: { type: "label", probabilities: { "0": 1, "1": 0, "2": 0 } },
		},
	];
	for (const answerSet of bodies)
		assert.deepEqual(read([work], answerSet), BAD_REPLY);
});

test("one probability per offered level: fewer or more is a bad reply", () => {
	for (const tierP of [
		{ "0": 0.5, "1": 0.5 },
		{ "0": 0.25, "1": 0.25, "2": 0.25, "3": 0.25 },
		{ "0": 0.5, "1": 0.5, x: 0 },
	])
		assert.deepEqual(read([TIER], answers(tierP)), BAD_REPLY);
});

// JSON text turns NaN and the infinities into null, which is no number either.
test("a value that is no number from 0 to 1 is a bad reply", () => {
	for (const bad of [
		"a",
		Number.NaN,
		Number.POSITIVE_INFINITY,
		Number.NEGATIVE_INFINITY,
		-0.1,
		1.1,
	])
		assert.deepEqual(
			read(
				[work],
				answers({ "0": 1, "1": 0, "2": 0 }, { "0": bad, "1": 0, "2": 0 }),
			),
			BAD_REPLY,
			String(bad),
		);
	assert.deepEqual(
		read([TIER], answers({ "0": Number.NaN, "1": -5, "2": 99 })),
		BAD_REPLY,
	);
	const edges = { "0": 0, "1": 1, "2": 0 };
	assert.deepEqual(read([work], answers(edges, edges)), {
		answers: [[work, edges]],
		yes: {},
		model: undefined,
		usage: undefined,
	});
});

test("the body asks each yes/no question by its key, beside the score questions", () => {
	assert.equal(
		SYSTEM_ONE.body([ASKING], STATE, "jev-latest"),
		'{"state":{"role":"coder","description":"Fix it","task":"Fix the bug."},"model":"jev-latest","questions":{"tier":{"type":"score","instructions":"Rate tier.","criteria":["low","middle","high"]},"sure":{"type":"noul","instructions":"Is it sure?","criteria":{"true":"Yes, sure.","false":"Not sure."}}}}',
	);
	assert.equal(SURE.question.type, "noul");
});

const TIER_P = { "0": 0.1, "1": 0.6, "2": 0.3 };
const noul = (value: unknown) => ({ type: "noul", noul: value });

test("a yes/no answer is read as the probability of yes", () => {
	assert.deepEqual(read([ASKING], { tier: dist(TIER_P), sure: noul(0.8) }), {
		answers: [[ASKING, TIER_P]],
		yes: { sure: 0.8 },
		model: undefined,
		usage: undefined,
	});
	for (const edge of [0, 1])
		assert.deepEqual(read([ASKING], { tier: dist(TIER_P), sure: noul(edge) }), {
			answers: [[ASKING, TIER_P]],
			yes: { sure: edge },
			model: undefined,
			usage: undefined,
		});
});

test("a missing yes/no answer, another type or a value that is no number from 0 to 1 is a bad reply", () => {
	const bad = [
		{ tier: dist(TIER_P) },
		{ tier: dist(TIER_P), sure: { type: "score", noul: 0.5 } },
		{ tier: dist(TIER_P), sure: { type: "noul" } },
		...["a", null, -0.1, 1.1].map((v) => ({
			tier: dist(TIER_P),
			sure: noul(v),
		})),
	];
	for (const reply of bad)
		assert.deepEqual(read([ASKING], reply), BAD_REPLY, JSON.stringify(reply));
});
