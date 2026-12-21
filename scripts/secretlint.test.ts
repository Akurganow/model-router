import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT } from "./repo-files.ts";

// A pattern that matches nothing switches its check off without a sign, so each
// pattern of .secretlintrc.yaml has a fault here, in the order of that file.
// The faults are joined at run time, so the scan of the tree passes this file.
const FAULTS = [
	["", "Users", "alice"].join("/"),
	["C:", "Users", "carol"].join("\\"),
	["sk", "a1B2c3D4e5F6"].join("-"),
	["pplx", "A1b2".repeat(12)].join("-"),
	["AIza", "A1b2C".repeat(7)].join(""),
	["Bearer", "abcd1234efgh5678"].join(" "),
];

type Message = { messageId: string; loc: { start: { line: number } } };

test("each pattern of .secretlintrc.yaml finds its fault", () => {
	const run = spawnSync(
		join(ROOT, "node_modules", ".bin", "secretlint"),
		["--stdinFileName=faults", "--format=json"],
		{ cwd: ROOT, encoding: "utf8", input: FAULTS.join("\n"), timeout: 30_000 },
	);
	const [result] = JSON.parse(run.stdout) as [{ messages: Message[] }];
	const lines = result.messages
		.filter(({ messageId }) => messageId === "PATTERN")
		.map(({ loc }) => loc.start.line);
	assert.deepEqual(lines, [1, 2, 3, 4, 5, 6]);
});
