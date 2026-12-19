import { readFileSync } from "node:fs";
import { DRIVERS } from "./drivers.ts";
import { get, isRecord } from "./stream.ts";
import type { Observed } from "./types.ts";

const ASSERTIONS = ["spawned", "routed", "line", "answered"] as const;
type Assertion = (typeof ASSERTIONS)[number];

export type Case = {
	id: string;
	harness: string;
	model: string;
	keyEnv: string;
	prompt: string;
	// The text the parent's final reply must contain, for the answered assertion.
	answer?: string;
	files: Record<string, unknown>;
	assert: Assertion[];
};

const FAILURES: Record<Assertion, (e: Observed, c: Case) => string | null> = {
	spawned: (e) => (e.spawns >= 1 ? null : "no subagent was spawned"),
	routed: (e) => (e.routed ? null : "the first spawn was not routed"),
	line: (e) => (e.line !== null ? null : "no decision line"),
	answered: (e, c) =>
		c.answer && e.reply?.includes(c.answer)
			? null
			: "the reply lacks the subagent's answer",
};

export function check(c: Case, observed: Observed): string[] {
	return c.assert.flatMap((name) => FAILURES[name](observed, c) ?? []);
}

const isText = (v: unknown): v is string => typeof v === "string" && v !== "";
const isNames = (v: unknown): v is string[] =>
	Array.isArray(v) && v.every(isText);

function caseProblems(c: unknown, at: string): string[] {
	if (!isRecord(c)) return [`${at}: expected an object`];
	const { harness, files, assert: asserts, answer } = c;
	const problems: string[] = [];
	for (const field of ["id", "harness", "model", "keyEnv", "prompt"])
		if (!isText(c[field]))
			problems.push(`${at}: ${field} must be a non-empty string`);
	if (isText(harness) && !(harness in DRIVERS))
		problems.push(`${at}: unknown harness ${harness}`);
	if (!isRecord(files)) problems.push(`${at}: files must be an object`);
	if (!isNames(asserts) || asserts.length === 0) {
		problems.push(`${at}: assert must be a non-empty list`);
	} else {
		for (const name of asserts)
			if (!(ASSERTIONS as readonly string[]).includes(name))
				problems.push(`${at}: unknown assertion ${name}`);
		if (asserts.includes("answered") && !isText(answer))
			problems.push(`${at}: answered needs a non-empty answer`);
	}
	return problems;
}

export function validateCases(raw: unknown): string[] {
	const list = isRecord(raw) ? get(raw, "cases") : undefined;
	if (!Array.isArray(list) || list.length === 0)
		return ["cases: expected a non-empty list"];
	const problems = list.flatMap((c, i) => caseProblems(c, `cases[${i}]`));
	const seen = new Set<string>();
	for (const c of list) {
		const id = isRecord(c) ? get(c, "id") : undefined;
		if (!isText(id)) continue;
		if (seen.has(id)) problems.push(`cases: duplicate id ${id}`);
		seen.add(id);
	}
	return problems;
}

export function loadCases(path: string): Case[] {
	const raw: unknown = JSON.parse(readFileSync(path, "utf8"));
	const problems = validateCases(raw);
	if (problems.length > 0)
		throw new Error(`invalid cases:\n${problems.join("\n")}`);
	return (raw as { cases: Case[] }).cases;
}
