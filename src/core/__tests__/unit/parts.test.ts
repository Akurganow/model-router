import assert from "node:assert/strict";
import { test } from "node:test";
import { tier } from "#core/parts/tier.ts";
import { work } from "#core/parts/work.ts";

test("both parts share one shape: a key, a score question and a pick function; tier adds its yes/no questions", () => {
	assert.deepEqual(Object.keys(tier).sort(), [
		"key",
		"pick",
		"question",
		"yesNo",
	]);
	assert.deepEqual(Object.keys(work).sort(), ["key", "pick", "question"]);
	for (const part of [tier, work]) {
		assert.deepEqual(Object.keys(part.question).sort(), [
			"criteria",
			"instructions",
			"type",
		]);
		assert.equal(part.question.type, "score");
		assert.equal(part.pick({ "0": 1, "1": 0, "2": 0 }), 0);
	}
});
