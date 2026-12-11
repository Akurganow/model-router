import assert from "node:assert/strict";
import { test } from "node:test";
import { levelOf } from "#core/parts/part.ts";
import { TIER_TEXTS, tier } from "#core/parts/tier.ts";

test("the tier question carries its key, the score type, instructions that name the task fields, and the three texts", () => {
	assert.equal(tier.key, "tier");
	assert.equal(tier.question.type, "score");
	for (const name of ["task", "role", "description"])
		assert.ok(tier.question.instructions.includes(`\`${name}\``));
	assert.deepEqual(tier.question.criteria, [...TIER_TEXTS]);
});

test("the calibrated data is three tier texts", () => {
	assert.equal(TIER_TEXTS.length, 3);
});

test("the tier goes down only when level 0 is clearly more likely, and up when level 2 has more than 0.71 of the middle's probability", () => {
	assert.equal(tier.pick({ "0": 0.1, "1": 0.48, "2": 0.42 }), 2);
	assert.equal(tier.pick({ "0": 0.1, "1": 0.6, "2": 0.3 }), 1);
	assert.equal(tier.pick({ "0": 0.05, "1": 0.35, "2": 0.6 }), 2);
	assert.equal(tier.pick({ "0": 0.45, "1": 0.4, "2": 0.15 }), 1);
	assert.equal(tier.pick({ "0": 0.55, "1": 0.4, "2": 0.05 }), 0);
	assert.equal(tier.pick({ "0": 0.34, "1": 0.33, "2": 0.33 }), 2);
});

test("the tier question carries two yes/no questions, judgment and visible, in their exact words", () => {
	assert.deepEqual(tier.yesNo?.questions, [
		{
			key: "judgment",
			question: {
				type: "noul",
				instructions: "Does `task` ask the agent for its own judgment?",
				criteria: {
					true: "The agent must judge the quality of something, decide between options, name a cause or draw a conclusion.",
					false:
						"The agent reports what a source says or carries out instructions it was given.",
				},
			},
		},
		{
			key: "visible",
			question: {
				type: "noul",
				instructions:
					"Could the caller see that the result of `task` is wrong without redoing the work?",
				criteria: {
					true: "A failed test, an error, a missing file or a quick look at a named source shows the mistake.",
					false:
						"The caller would have to do the work again to learn that the result is wrong.",
				},
			},
		},
	]);
});

// Each row: the tier probabilities 0/1/2, the judgment answer, the visible answer and the level.
const ROWS: readonly [
	p: readonly [number, number, number],
	judgment: number,
	visible: number,
	level: number,
	why: string,
][] = [
	[[0.05, 0.6, 0.35], 0.9, 0.5, 2, "judgment raises a middle pick"],
	[[0.05, 0.6, 0.35], 0.5, 0.5, 1, "unsure answers leave it"],
	[[0.02, 0.9, 0.08], 0.83, 0.55, 1, "a small boost leaves a clear middle"],
	[[0.1, 0.48, 0.42], 0.05, 0.95, 2, "a boost never lowers"],
	[[0.55, 0.4, 0.05], 0.5, 0.5, 0, "unsure answers leave a low pick"],
	[
		[0.55, 0.4, 0.05],
		0.9,
		0.3,
		2,
		"both ends pass, the boosted end is likelier",
	],
	[[0.05, 0.6, 0.22], 0.8, 0.5, 2, "a boost of 2 lifts 0.22"],
	[[0.05, 0.6, 0.21], 0.8, 0.5, 1, "a boost of 2 leaves 0.21"],
	[[0.05, 0.6, 0.07], 0.8, 0.4, 2, "a boost of 6.75 lifts 0.07"],
	[[0.05, 0.6, 0.06], 0.8, 0.4, 1, "a boost of 6.75 leaves 0.06"],
	[[0, 0.99, 0.01], 1, 0, 2, "the clamp keeps a certain yes finite"],
	[[0.1, 0.48, 0.42], 0, 1, 2, "the clamp keeps a certain no finite"],
];

test("the judgment and visible answers raise the tier and never lower it", () => {
	for (const [[p0, p1, p2], judgment, visible, level, why] of ROWS)
		assert.equal(
			levelOf(tier, { 0: p0, 1: p1, 2: p2 }, { judgment, visible }),
			level,
			why,
		);
});
