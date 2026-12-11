export type Level = 0 | 1 | 2;
export type Probabilities = Record<`${Level}`, number>;
export type YesNo = {
	readonly key: string;
	readonly question: {
		readonly type: "noul";
		readonly instructions: string;
		readonly criteria: { readonly true: string; readonly false: string };
	};
};
// The probability of yes for each yes/no question of one request, by its key.
export type YesAnswers = Readonly<Record<string, number>>;
export type Part = {
	readonly key: string;
	readonly question: {
		readonly type: "score";
		readonly instructions: string;
		readonly criteria: readonly [string, string, string];
	};
	// The rule on the part's own answer. The fitting scripts fit this rule alone.
	readonly pick: (probabilities: Probabilities) => Level;
	// The yes/no questions asked beside the part's question, and how their answers change the
	// probabilities that the pick reads.
	readonly yesNo?: {
		readonly questions: readonly YesNo[];
		readonly weigh: (
			probabilities: Probabilities,
			yes: YesAnswers,
		) => Probabilities;
	};
};

export const LEVELS: readonly Level[] = [0, 1, 2];

// The middle is the default. An end wins only when it is more than its factor times as likely as the middle. When both ends win, the likelier one does, and equal ends stay at the middle.
export const fromMiddle =
	(down: number, up: number) =>
	(p: Probabilities): Level => {
		const low = p[0] > down * p[1];
		const high = p[2] > up * p[1];
		if (low && high) return p[0] > p[2] ? 0 : p[2] > p[0] ? 2 : 1;
		return low ? 0 : high ? 2 : 1;
	};

// The yes/no questions that one request asks for these parts.
export const yesNoQuestions = (parts: readonly Part[]): readonly YesNo[] =>
	parts.flatMap((part) => part.yesNo?.questions ?? []);

// The level of a part from its own answer and the answers to its yes/no questions.
export const levelOf = (
	part: Part,
	probabilities: Probabilities,
	yes: YesAnswers,
): Level =>
	part.pick(part.yesNo ? part.yesNo.weigh(probabilities, yes) : probabilities);
