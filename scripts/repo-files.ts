import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../", import.meta.url));
export const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

/**
 * Returns one job of a workflow: its header and the lines up to the next line
 * indented two spaces. A workflow indents each job two spaces under `jobs:` and
 * its keys four. Fails the test when the job is missing.
 */
export function jobBlock(workflow: string, job: string): string {
	const lines = workflow.split("\n");
	const first = lines.indexOf(`  ${job}:`);
	assert.notEqual(first, -1, `no ${job} job`);
	const length = lines
		.slice(first + 1)
		.findIndex((line) => /^ {2}\S/.test(line));
	return lines
		.slice(first, length === -1 ? undefined : first + 1 + length)
		.join("\n");
}
