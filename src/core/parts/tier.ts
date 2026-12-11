import { fromMiddle, type Part, type YesNo } from "./part.ts";

// TIER_DOWN was fitted on calibration.jsonl. TIER_UP was lowered after a measurement of real briefs by kind.
// The three boost constants were chosen on half of the briefs of a later measurement.
// plugins/model-router/docs/model-choice.md gives the measurements.
const TIER_DOWN = 2 ** 0.25;
const TIER_UP = 2 ** -0.5;
const JUDGMENT_POWER = 1.5;
const VISIBLE_POWER = 3;
const BOOST_DIVISOR = 4;
// An answer of 0 or 1 would make its odds zero or infinite.
const LOWEST_ANSWER = 0.01;
const HIGHEST_ANSWER = 0.99;

const TIER_INSTRUCTIONS =
	"How much judgment does completing `task` require from an agent whose role is `role`? `description` is the caller's one-line summary of the task.";

export const TIER_TEXTS = [
	"Lookup or transcription: the brief names the exact files to read or string to find, or holds the exact code, config or prose to write. It gives the commands to run and the check that proves the work done. No choice is left.",
	"Bounded judgment: the brief fixes the goal, and whatever it leaves open is routine. Check work against stated requirements, fix named defects, implement from a given plan or spec, or answer a question from a few named files.",
	"Open judgment: the part the brief leaves open is hard to get right, or a wrong choice there would be easy to miss. Make a design decision that other work depends on, find a cause the symptom does not show, solve a problem with no standard method, or judge risks and flaws that are easy to miss.",
] as const;

const judgment: YesNo = {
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
};

const visible: YesNo = {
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
};

const odds = (yes: number): number => {
	const p = Math.min(HIGHEST_ANSWER, Math.max(LOWEST_ANSWER, yes));
	return p / (1 - p);
};

// How many times likelier level 2 becomes. It is never below 1, so the two answers can raise a level and never lower one.
const boost = (judged: number, seen: number): number =>
	Math.max(
		1,
		(odds(judged) ** JUDGMENT_POWER * odds(seen) ** -VISIBLE_POWER) /
			BOOST_DIVISOR,
	);

export const tier: Part = {
	key: "tier",
	question: {
		type: "score",
		instructions: TIER_INSTRUCTIONS,
		criteria: TIER_TEXTS,
	},
	pick: fromMiddle(TIER_DOWN, TIER_UP),
	yesNo: {
		questions: [judgment, visible],
		weigh: (p, yes) => {
			const judged = yes[judgment.key];
			const seen = yes[visible.key];
			// The reply reader rejects a reply that lacks either answer, so this branch only satisfies the type check.
			if (judged === undefined || seen === undefined) return p;
			return { ...p, 2: p[2] * boost(judged, seen) };
		},
	},
};
