import {
	LEVELS,
	type Probabilities,
	type YesNo,
	yesNoQuestions,
} from "#core/parts/part.ts";
import { isRecord } from "#utils/guards.ts";
import type { Format } from "./format.ts";
import {
	isProbability,
	levelProbabilities,
	replyReader,
	stateText,
	usageNamed,
} from "./shared.ts";

// The answers as a list: the one item with the question's name, or none when no item or two items carry it.
function namedItem(answers: unknown, key: string) {
	if (!Array.isArray(answers)) return undefined;
	const [item, ...others] = answers
		.filter(isRecord)
		.filter(({ name }) => name === key);
	return others.length > 0 ? undefined : item;
}

// The value, not the position or the label, says which level a probability belongs to.
function listAnswer(answers: unknown, key: string): Probabilities | undefined {
	const item = namedItem(answers, key);
	if (!item) return undefined;
	const { type, probabilities } = item;
	if (type !== "score" || !Array.isArray(probabilities)) return undefined;
	// Three entries that hold 0, 1 and 2 leave no repeated and no fourth level.
	if (probabilities.length !== LEVELS.length) return undefined;
	const byValue = new Map<unknown, unknown>();
	for (const entry of probabilities) {
		if (!isRecord(entry)) return undefined;
		const { value, probability } = entry;
		byValue.set(value, probability);
	}
	return levelProbabilities(byValue.get(0), byValue.get(1), byValue.get(2));
}

// A predicate answer holds the probability that the predicate is true.
function listYes(answers: unknown, key: string): number | undefined {
	const { type, probability } = namedItem(answers, key) ?? {};
	return type === "predicate" && isProbability(probability)
		? probability
		: undefined;
}

// A predicate takes no field for the meanings of yes and no, so its instructions carry them.
const predicate = ({ key, question }: YesNo) => ({
	type: "predicate",
	name: key,
	instructions: `${question.instructions}\nYes means: ${question.criteria.true}\nNo means: ${question.criteria.false}`,
});

export const OPENAI_DECISIONS: Format = {
	body: (parts, state, model) =>
		JSON.stringify({
			model,
			input: stateText(state),
			questions: [
				...parts.map(({ key, question }) => ({
					type: "score",
					name: key,
					instructions: question.instructions,
					levels: question.criteria.map((description, index) => ({
						label: String(index),
						description,
					})),
				})),
				...yesNoQuestions(parts).map(predicate),
			],
		}),
	read: replyReader(
		listAnswer,
		listYes,
		usageNamed("input_tokens", "output_tokens"),
	),
};
