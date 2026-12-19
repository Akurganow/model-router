import type { Level } from "#core/parts/part.ts";
import { get, isRecord, jevModel, jsonLines } from "./stream.ts";
import type { Driver, Observed } from "./types.ts";

const SPAWN_TOOL = "Agent";
// `$.ui.log` reaches a stream-json host as a system event of this subtype.
const LOG_SUBTYPE = "ui_log";
// The plugin writes "L<tier> <model> · <effort> · p=<tier>/<work>"; the host may prefix its name.
const DECISION_LINE =
	/^(?:model-router )?L(?<tier>[012]) (?<target>\S+) · (?<effort>caller effort|[^\s·]+) · p=\d+(?:\.\d+)?\/\d+(?:\.\d+)?/;

const emptyObserved = (): Observed => ({
	spawns: 0,
	routed: false,
	line: null,
	tier: null,
	effort: null,
	target: null,
	reply: null,
	jev: null,
});

function countSpawns(event: Record<string, unknown>): number {
	const message = get(event, "message");
	if (get(event, "type") !== "assistant" || !isRecord(message)) return 0;
	const content = get(message, "content");
	if (!Array.isArray(content)) return 0;
	return content.filter(
		(b) =>
			isRecord(b) &&
			get(b, "type") === "tool_use" &&
			get(b, "name") === SPAWN_TOOL,
	).length;
}

export const claude: Driver = {
	command: (prompt, model) => [
		"claude",
		"-p",
		prompt,
		"--model",
		model,
		"--output-format",
		"stream-json",
		"--verbose",
		"--allowedTools",
		"Agent",
		"Read",
	],
	parse({ stdout }) {
		const observed = emptyObserved();
		for (const event of jsonLines(stdout)) {
			observed.spawns += countSpawns(event);
			const result = get(event, "result");
			if (get(event, "type") === "result" && typeof result === "string")
				observed.reply = result;
			if (observed.line !== null) continue;
			const text = get(event, "text");
			if (get(event, "subtype") !== LOG_SUBTYPE || typeof text !== "string")
				continue;
			const groups = DECISION_LINE.exec(text)?.groups;
			if (!groups) continue;
			observed.line = text;
			observed.routed = true;
			const { tier, target, effort } = groups;
			observed.tier = Number(tier) as Level;
			observed.target = target ?? null;
			observed.effort = effort ?? null;
			observed.jev = jevModel(text);
		}
		return observed;
	},
};
