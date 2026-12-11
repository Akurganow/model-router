import { tier } from "#core/parts/tier.ts";
import { work } from "#core/parts/work.ts";
import type { Rule } from "#scripts/compare-rules.ts";

// The shipped pick on the score probabilities, without the yes/no boost, so that it compares like with like against the other rules.
const rule: Rule = {
	name: "current",
	fit: () => ({ tier: tier.pick, work: work.pick }),
};
export default rule;
