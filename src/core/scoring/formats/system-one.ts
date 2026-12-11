import type { Format } from "./format.ts";
import {
	mapAnswer,
	mapYes,
	questionMap,
	replyReader,
	usageNamed,
} from "./shared.ts";

// The body of POST /v1/systemone: the state, the model and one score question for each part and the yes/no questions of the parts.
export const SYSTEM_ONE: Format = {
	body: (parts, state, model) =>
		JSON.stringify({ state, model, questions: questionMap(parts) }),
	read: replyReader(
		mapAnswer,
		mapYes,
		usageNamed("input_tokens", "output_tokens"),
	),
};
