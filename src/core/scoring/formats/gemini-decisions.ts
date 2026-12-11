import type { YesNo } from "#core/parts/part.ts";
import type { Format } from "./format.ts";
import {
	mapAnswer,
	mapYes,
	questionMap,
	replyReader,
	stateText,
	usageNamed,
} from "./shared.ts";

// Google's noul names the meanings of yes and no `true_description` and `false_description`.
const googleNoul = ({ type, instructions, criteria }: YesNo["question"]) => ({
	type,
	instructions,
	criteria: {
		true_description: criteria.true,
		false_description: criteria.false,
	},
});

export const GEMINI_DECISIONS: Format = {
	body: (parts, state, model) =>
		JSON.stringify({
			model,
			input: stateText(state),
			questions: questionMap(parts, googleNoul),
		}),
	read: replyReader(
		mapAnswer,
		mapYes,
		usageNamed("total_input_tokens", "total_output_tokens"),
	),
};
