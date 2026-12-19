import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fitWarnings } from "#scripts/jev-fit.ts";
import { type Case, check } from "./cases.ts";
import { DRIVERS } from "./drivers.ts";
import { harnessEnv, normalisePaths, scrub, TYPESAFE_KEY } from "./scrub.ts";
import type { Observed } from "./types.ts";

const CASE_TIMEOUT_MS = 600_000;
const VERSION_TIMEOUT_MS = 30_000;
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const MS_PER_SECOND = 1000;
export const JSON_INDENT = 2;

type CaseResult = {
	case: string;
	harness: string;
	harnessVersion: string;
	model: string;
	date: string;
	durationS: number;
	exitCode: number | null;
	observed: Observed;
	failures: string[];
	// A warning never fails a case.
	warnings: string[];
	passed: boolean;
	stdout: string;
	stderr: string;
};

const ENV_PLACEHOLDERS: readonly (readonly [string, string])[] = [
	["RUNNER_TEMP", "<runner-temp>"],
	["GITHUB_WORKSPACE", "<workspace>"],
];

function pathRoots(workDir: string): [string, string][] {
	const roots: [string, string][] = [
		[workDir, "<work>"],
		[realpathSync(workDir), "<work>"],
		[tmpdir(), "<tmp>"],
		[homedir(), "<home>"],
	];
	for (const [name, placeholder] of ENV_PLACEHOLDERS) {
		const value = process.env[name];
		if (value) roots.push([value, placeholder]);
	}
	return roots;
}

export function missingKeys(c: Case, env: NodeJS.ProcessEnv): string[] {
	return [c.keyEnv, TYPESAFE_KEY].filter((name) => !env[name]);
}

function runHarness(c: Case, workDir: string, env: Record<string, string>) {
	const driver = DRIVERS[c.harness];
	if (!driver) throw new Error(`unknown harness ${c.harness}`);
	const [bin = "", ...args] = driver.command(c.prompt, c.model);
	const run = spawnSync(bin, args, {
		cwd: workDir,
		env,
		encoding: "utf8",
		timeout: CASE_TIMEOUT_MS,
		maxBuffer: MAX_OUTPUT_BYTES,
		stdio: ["ignore", "pipe", "pipe"],
	});
	const version = spawnSync(bin, ["--version"], {
		env,
		encoding: "utf8",
		timeout: VERSION_TIMEOUT_MS,
	});
	return { driver, run, version: (version.stdout ?? "").trim() };
}

export function runCase(c: Case): CaseResult {
	const workDir = mkdtempSync(join(tmpdir(), "evals-work-"));
	try {
		for (const [name, content] of Object.entries(c.files))
			writeFileSync(
				join(workDir, name),
				`${JSON.stringify(content, null, JSON_INDENT)}\n`,
			);
		for (const [name, text] of Object.entries(DRIVERS[c.harness]?.files ?? {}))
			writeFileSync(join(workDir, name), text);
		const env = harnessEnv(process.env, [c.keyEnv]);
		const started = Date.now();
		const { driver, run, version } = runHarness(c, workDir, env);
		const durationS = Math.round((Date.now() - started) / MS_PER_SECOND);
		const stdout = run.stdout ?? "";
		const stderr = run.stderr ?? "";
		const observed = driver.parse({ stdout, stderr });
		const failures = check(c, observed);
		if (run.error) failures.push(`harness failed to run: ${run.error.message}`);
		else if (run.status !== 0) failures.push(`harness exited ${run.status}`);
		const clean = (text: string) =>
			normalisePaths(scrub(text, process.env), pathRoots(workDir));
		const result: CaseResult = {
			case: c.id,
			harness: c.harness,
			harnessVersion: version,
			model: c.model,
			date: new Date().toISOString(),
			durationS,
			exitCode: run.status,
			observed,
			failures,
			warnings: fitWarnings([observed.jev]),
			passed: failures.length === 0,
			stdout: clean(stdout),
			stderr: clean(stderr),
		};
		return JSON.parse(clean(JSON.stringify(result))) as CaseResult;
	} finally {
		rmSync(workDir, { recursive: true, force: true });
	}
}
