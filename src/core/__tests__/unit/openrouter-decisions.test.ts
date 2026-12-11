import assert from "node:assert/strict";
import { test } from "node:test";
import {
	ASKING,
	STATE,
	TIER,
	WORK,
} from "#core/__tests__/support/format-inputs.ts";
import { OPENROUTER_REPLY as REPLY } from "#core/__tests__/support/replies.ts";
import { OPENROUTER_DECISIONS } from "#core/scoring/formats/openrouter-decisions.ts";

test("the body holds the state as text, the model and the questions by key", () => {
	assert.equal(
		OPENROUTER_DECISIONS.body(
			[TIER, WORK],
			STATE,
			"openai/gpt-6-luna-decisions",
		),
		String.raw`{"state":"{\"role\":\"coder\",\"description\":\"Fix it\",\"task\":\"Fix the bug.\"}","model":"openai/gpt-6-luna-decisions","questions":{"tier":{"type":"score","instructions":"Rate tier.","criteria":["low","middle","high"]},"work":{"type":"score","instructions":"Rate work.","criteria":["low","middle","high"]}}}`,
	);
});

test("the recorded reply reads with the dated model name and the two counts", () => {
	assert.deepEqual(OPENROUTER_DECISIONS.read([TIER, WORK], REPLY), {
		answers: [
			[TIER, { 0: 0.02, 1: 0.03, 2: 0.95 }],
			[WORK, { 0: 0.54, 1: 0.43, 2: 0.03 }],
		],
		yes: {},
		model: "openai/gpt-6-luna-decisions-20261006",
		usage: { input_tokens: 488, output_tokens: 0 },
	});
});

test("a yes/no question goes as a noul by its key, and its answer is read as the probability of yes", () => {
	assert.equal(
		OPENROUTER_DECISIONS.body([ASKING], STATE, "typesafe/jev-latest"),
		String.raw`{"state":"{\"role\":\"coder\",\"description\":\"Fix it\",\"task\":\"Fix the bug.\"}","model":"typesafe/jev-latest","questions":{"tier":{"type":"score","instructions":"Rate tier.","criteria":["low","middle","high"]},"sure":{"type":"noul","instructions":"Is it sure?","criteria":{"true":"Yes, sure.","false":"Not sure."}}}}`,
	);
	const tierAnswer =
		'"tier":{"type":"score","probabilities":{"0":0.1,"1":0.6,"2":0.3}}';
	assert.deepEqual(
		OPENROUTER_DECISIONS.read(
			[ASKING],
			`{"answers":{${tierAnswer},"sure":{"type":"noul","noul":0.96}}}`,
		),
		{
			answers: [[ASKING, { 0: 0.1, 1: 0.6, 2: 0.3 }]],
			yes: { sure: 0.96 },
			model: undefined,
			usage: undefined,
		},
	);
	assert.deepEqual(
		OPENROUTER_DECISIONS.read([ASKING], `{"answers":{${tierAnswer}}}`),
		{ failure: "malformed" },
	);
});
