import { ENTRY_SEPARATOR, LINE_PREFIX } from "#core/output/line.ts";
import type { Level } from "#core/parts/part.ts";
import { get, isRecord, jevModel, jsonLines } from "./stream.ts";
import type { Driver, Observed } from "./types.ts";

const SPAWN_TOOL = "task";
// Background tasks, omp's default, let print mode exit before the subagent's answer arrives.
const SETTINGS_OVERLAY = "omp-evals.yml";
// The extension prints "model-router task <n>: L<level> <role> · <effort> · p=<tier>/<work>" to stderr when omp has no UI.
// A batch is one line of entries joined by " | ". A slot with no model prints "<slot> model <state>" in place of the role.
// The effort is a level, or the label of the effort omp keeps, such as "caller effort".
// The eval scripts read the plugin from outside and import nothing from `src/adapters/`, so the role mark is spelled again here.
const ROLE_MARK = "@";
const ENTRY_NUMBER = /^task (\d+): /;
const DECISION_ENTRY =
	/^task \d+: L(?<tier>[012]) (?<target>@\w+|\w+ model \w+) · (?<effort>[^·]+?) · p=\d+(?:\.\d+)?\/\d+(?:\.\d+)?/;

function spawnCount(stdout: string): number {
	let count = 0;
	for (const event of jsonLines(stdout)) {
		if (
			get(event, "type") !== "tool_execution_start" ||
			get(event, "toolName") !== SPAWN_TOOL
		)
			continue;
		const args = get(event, "args");
		const tasks = isRecord(args) ? get(args, "tasks") : undefined;
		count += Array.isArray(tasks) ? tasks.length : 1;
	}
	return count;
}

function lastReply(stdout: string): string | null {
	let reply: string | null = null;
	for (const event of jsonLines(stdout)) {
		const message = get(event, "message");
		if (get(event, "type") !== "message_end" || !isRecord(message)) continue;
		const content = get(message, "content");
		if (get(message, "role") !== "assistant" || !Array.isArray(content))
			continue;
		const text = content
			.map((b) =>
				isRecord(b) && get(b, "type") === "text" ? get(b, "text") : "",
			)
			.join("");
		if (text.trim() !== "") reply = text.trim();
	}
	return reply;
}

export const omp: Driver = {
	files: { [SETTINGS_OVERLAY]: "async:\n  enabled: false\n" },
	command: (prompt, model) => [
		"omp",
		"-p",
		"--config",
		SETTINGS_OVERLAY,
		"--mode",
		"json",
		"--no-session",
		"--no-title",
		"--auto-approve",
		// The case needs only the spawn and a file read, so no shell can read the keys in the environment.
		"--tools",
		"task,read",
		"--thinking",
		"low",
		"--model",
		model,
		"--smol",
		model,
		"--slow",
		model,
		prompt,
	],
	parse({ stdout, stderr }) {
		const observed: Observed = {
			spawns: spawnCount(stdout),
			routed: false,
			line: null,
			tier: null,
			effort: null,
			target: null,
			reply: lastReply(stdout),
			jev: null,
		};
		// The first routed item is the one observed. A later line for the same item holds, as the README says.
		let item: string | undefined;
		for (const text of stderr.split("\n")) {
			if (!text.startsWith(LINE_PREFIX)) continue;
			for (const entry of text
				.slice(LINE_PREFIX.length)
				.split(ENTRY_SEPARATOR)) {
				const number = ENTRY_NUMBER.exec(entry)?.[1];
				const groups = DECISION_ENTRY.exec(entry)?.groups;
				if (item === undefined && groups) item = number;
				if (number === undefined || number !== item) continue;
				record(observed, entry, groups);
			}
		}
		return observed;
	},
};

// A routed entry fills the decision fields, and any other entry clears them.
function record(
	observed: Observed,
	entry: string,
	groups: Record<string, string> | undefined,
): void {
	const { tier, effort, target } = groups ?? {};
	observed.routed = groups !== undefined;
	observed.line = groups ? entry : null;
	observed.tier = tier === undefined ? null : (Number(tier) as Level);
	observed.effort = effort ?? null;
	observed.target = target?.startsWith(ROLE_MARK) ? target : null;
	observed.jev = groups ? jevModel(entry) : null;
}
