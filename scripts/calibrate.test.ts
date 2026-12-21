import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, mock, test } from "node:test";
import { ROLE_CAP } from "#core/brief/brief.ts";
import { type Choice, plan } from "#core/providers/provider.ts";
import { type Case, caseHead, main, readKey, runCase } from "./calibrate.ts";
import { FITTED_ON, fitWarning } from "./jev-fit.ts";
import { OTHER_JEV } from "./jev-fit-fakes.ts";

const DIRECT: Choice = { provider: "typesafe", gateway: "direct" };
const CASE: Case = {
	role: "coder",
	description: "Fix it",
	text: "Fix the bug. Authorization: Bearer abc.def.ghi",
	expected: 2,
	work: 1,
};
const score = (a: number, b: number, c: number) => ({
	type: "score",
	probabilities: { 0: a, 1: b, 2: c },
});
const noul = (yes: number) => ({ type: "noul", noul: yes });
// Answers that leave the tier probabilities as they are.
const YES = { judgment: noul(0.4), visible: noul(0.6) };
const REPLY = {
	model: "jev-1.14.0",
	answers: {
		tier: score(0.1, 0.2, 0.7),
		work: score(0.1, 0.8, 0.1),
		...YES,
	},
};

test("runCase sends the brief through the client and returns the decision", async () => {
	const seen: { url: string; body: string; signal: unknown }[] = [];
	const fetchFn = async (url: string, init: RequestInit = {}) => {
		seen.push({ url, body: String(init.body), signal: init.signal });
		return new Response(JSON.stringify(REPLY), {
			headers: { "content-type": "application/json" },
		});
	};
	const d = await runCase(
		CASE,
		plan(DIRECT, { typesafe: "test-key" }),
		fetchFn,
	);
	assert.ok(!("skipped" in d));
	const { tier, work } = d.parts;
	assert.equal(tier?.level, 2);
	assert.equal(work?.level, 1);
	assert.equal(d.model, "jev-1.14.0");
	assert.deepEqual(d.yes, { judgment: 0.4, visible: 0.6 });
	assert.equal(seen.length, 1);
	assert.deepEqual(Object.keys(JSON.parse(seen[0]?.body ?? "").questions), [
		"tier",
		"work",
		"judgment",
		"visible",
	]);
	assert.match(
		seen[0]?.url ?? "",
		/^https:\/\/api\.typesafe\.ai\/v1\/systemone/,
	);
	assert.ok(!seen[0]?.body.includes("abc.def.ghi"), "the brief is redacted");
	assert.ok(seen[0]?.signal instanceof AbortSignal);
});

test("runCase sends the role collapsed and cut to the role cap", async () => {
	let body = "";
	const fetchFn = async (_url: string, init: RequestInit = {}) => {
		body = String(init.body);
		return replying();
	};
	const role = `coder\n\n  helper ${"x".repeat(ROLE_CAP * 2)}`;
	await runCase(
		{ ...CASE, role },
		plan(DIRECT, { typesafe: "test-key" }),
		fetchFn,
	);
	assert.ok(body.includes("coder helper x"), "whitespace is collapsed");
	assert.ok(!body.includes("x".repeat(ROLE_CAP)), "the role is cut");
});

// The key is joined at run time, so the owner-setup scan reads no key here.
test("runCase masks the description like the plugins do", async () => {
	let body = "";
	const fetchFn = async (_url: string, init: RequestInit = {}) => {
		body = String(init.body);
		return replying();
	};
	const key = ["sk", "a1B2c3D4e5F6g7H8"].join("-");
	await runCase(
		{ ...CASE, description: `Fix it with ${key}` },
		plan(DIRECT, { typesafe: "test-key" }),
		fetchFn,
	);
	assert.equal(JSON.parse(body).state.description, "Fix it with ***");
});

test("the printed head of a case is redacted like the request", () => {
	const head = caseHead("Bearer abc.def-123 then\nthe task");
	assert.equal(head, "Bearer *** then the task");
});

const replying = async () =>
	new Response(JSON.stringify(REPLY), {
		headers: { "content-type": "application/json" },
	});
const piped = (text: string) =>
	Readable.from([text], { encoding: "utf8" }) as unknown as NodeJS.ReadStream;

function typing(...chunks: string[]) {
	const stdin = Object.assign(new EventEmitter(), {
		isTTY: true,
		raw: [] as boolean[],
		setEncoding() {},
		setRawMode(on: boolean) {
			stdin.raw.push(on);
		},
		resume() {},
		pause() {},
	});
	const key = readKey(
		stdin as unknown as NodeJS.ReadStream,
		"openrouter",
		"https://openrouter.ai/api/v1/systemone",
	);
	for (const chunk of chunks) stdin.emit("data", chunk);
	return { key, stdin };
}

function recorded() {
	const out: string[] = [];
	const record = (text: unknown) => void out.push(`${text}`);
	mock.method(console, "log", record);
	mock.method(console, "error", record);
	mock.method(process.stderr, "write", record);
	return out;
}

afterEach(() => mock.restoreAll());

test("a key piped on stdin is read and trimmed", async () => {
	assert.equal(
		await readKey(piped("  secret-key\n"), "typesafe", "https://example.test"),
		"secret-key",
	);
});

test("a typed key ends at enter, and backspace removes a character", async () => {
	const out = recorded();
	const { key, stdin } = typing("abx", "\x7f", "c\r");
	assert.equal(await key, "abc");
	assert.deepEqual(stdin.raw, [true, false]);
	assert.match(
		out.join(""),
		/openrouter API key for https:\/\/openrouter\.ai\/api\/v1\/systemone: /,
	);
});

test("ctrl-c stops with the interrupted exit code", () => {
	recorded();
	const exit = mock.method(process, "exit", (code: number) => {
		throw new Error(`exit ${code}`);
	});
	assert.throws(() => typing("\x03"), /exit 130/);
	assert.equal(exit.mock.callCount(), 1);
});

test("main without a key prints the usage and exits 2 before any request", async () => {
	const out = recorded();
	let requests = 0;
	const fetchFn = async () => {
		requests++;
		return replying();
	};
	assert.equal(await main(["typesafe"], piped(""), fetchFn), 2);
	assert.match(out.join("\n"), /usage: node scripts\/calibrate\.ts/);
	assert.equal(requests, 0);
});

for (const args of [
	[],
	["jev-latest"],
	["TypeSafe"],
	["openrouter", "jev-latest", "extra"],
	["typesafe", "--record"],
	["typesafe", "--cases"],
	["typesafe", "--record", "--cases", "x.jsonl"],
])
	test(`main with arguments ${JSON.stringify(args)} prints the usage and exits 2 before the key`, async () => {
		const out = recorded();
		const stdin = piped("test-key\n");
		assert.equal(await main(args, stdin, replying), 2);
		const text = out.join("\n");
		assert.match(
			text,
			/usage: node scripts\/calibrate\.ts <typesafe\|openrouter> \[model\]/,
		);
		assert.match(text, /https:\/\/api\.typesafe\.ai/);
		assert.match(text, /https:\/\/openrouter\.ai\/api/);
		assert.equal(stdin.readableEnded, false, "the key stays unread");
	});

test("main sends every case to the named provider's host with the named model", async () => {
	recorded();
	const seen: { url: string; body: string }[] = [];
	const fetchFn = async (url: string, init: RequestInit = {}) => {
		seen.push({ url, body: String(init.body) });
		return replying();
	};
	await main(["openrouter", "jev-1.14.0"], piped("test-key"), fetchFn);
	assert.ok(seen.length > 0);
	for (const { url, body } of seen) {
		assert.match(url, /^https:\/\/openrouter\.ai\/api\/v1\/systemone/);
		assert.match(body, /"model":"typesafe\/jev-1\.14"/);
	}
});

test("main reports each miss with its probability and fails below the bar", async () => {
	const out = recorded();
	const code = await main(["typesafe"], piped("test-key\n"), replying);
	assert.equal(code, 1);
	const text = out.join("\n");
	assert.match(text, /miss tier {2}expected 0 {2}got 2 {2}p=0\.70 {2}/);
	assert.match(text, /tier agreement 41% \(105\/258\), bar 85%/);
	assert.match(text, /jev-1\.16\.0 answered as jev-1\.14\.0/);
});

test("a case without a work label counts for the tier question and not for the work question", async () => {
	const out = recorded();
	const { work: _, ...tierOnly } = CASE;
	const dir = mkdtempSync(join(tmpdir(), "calibrate-"));
	const cases = join(dir, "cases.jsonl");
	writeFileSync(cases, `${JSON.stringify(CASE)}\n${JSON.stringify(tierOnly)}`);
	const args = ["typesafe", "--cases", cases];
	assert.equal(await main(args, piped("test-key"), replying), 0);
	const text = out.join("\n");
	assert.match(text, /tier agreement 100% \(2\/2\)/);
	assert.match(text, /work agreement 100% \(1\/1\)/);
	rmSync(dir, { recursive: true });
});

test("main --record exits 2 before the key when the file cannot be written", async () => {
	const out = recorded();
	const stdin = piped("test-key\n");
	const file = join(tmpdir(), "calibrate-missing-dir", "x", "record.jsonl");
	assert.equal(await main(["typesafe", "--record", file], stdin, replying), 2);
	assert.match(out.join("\n"), /cannot write/);
	assert.equal(stdin.readableEnded, false, "the key stays unread");
});

test("main exits 2 before the key and keeps an old --record file when --cases cannot be read", async () => {
	const out = recorded();
	const stdin = piped("test-key\n");
	const dir = mkdtempSync(join(tmpdir(), "calibrate-"));
	const record = join(dir, "record.jsonl");
	writeFileSync(record, "old record\n");
	const cases = join(dir, "missing", "cases.jsonl");
	assert.equal(
		await main(
			["typesafe", "--record", record, "--cases", cases],
			stdin,
			replying,
		),
		2,
	);
	assert.match(out.join("\n"), /cannot read/);
	assert.equal(readFileSync(record, "utf8"), "old record\n");
	assert.equal(stdin.readableEnded, false, "the key stays unread");
	rmSync(dir, { recursive: true });
});

test("main --record writes each case's labels, probabilities and yes/no answers as JSONL", async () => {
	recorded();
	const dir = mkdtempSync(join(tmpdir(), "calibrate-"));
	const file = join(dir, "record.jsonl");
	await main(["typesafe", "--record", file], piped("test-key"), replying);
	const rows = readFileSync(file, "utf8")
		.trim()
		.split("\n")
		.map((l) => JSON.parse(l));
	assert.equal(rows.length, 258);
	assert.deepEqual(Object.keys(rows[0]), [
		"description",
		"expected",
		"work",
		"tier",
		"workProbabilities",
		"yes",
		"model",
	]);
	assert.deepEqual(Object.keys(rows[0].tier), ["0", "1", "2"]);
	assert.deepEqual(rows[0].yes, { judgment: 0.4, visible: 0.6 });
	rmSync(dir, { recursive: true });
});

test("main prints a case whose reply lacks a part as skipped", async () => {
	const out = recorded();
	const noWork = { model: "m", answers: { tier: REPLY.answers.tier } };
	const fetchFn = async () =>
		new Response(JSON.stringify(noWork), {
			headers: { "content-type": "application/json" },
		});
	assert.equal(await main(["typesafe"], piped("test-key"), fetchFn), 1);
	assert.match(out.join("\n"), /^skip /m);
});

function streams() {
	const out: string[] = [];
	const err: string[] = [];
	mock.method(console, "log", (text: unknown) => void out.push(`${text}`));
	mock.method(console, "error", (text: unknown) => void err.push(`${text}`));
	mock.method(process.stderr, "write", (text: unknown) => {
		err.push(`${text}`);
		return true;
	});
	return { out, err };
}

const answeringAs = (model: string) => async () =>
	new Response(JSON.stringify({ ...REPLY, model }), {
		headers: { "content-type": "application/json" },
	});

test("main warns on stderr when Jev answers as another model than the fit, and keeps the agreement's exit code", async () => {
	const { out, err } = streams();
	const code = await main(
		["typesafe"],
		piped("test-key"),
		answeringAs(OTHER_JEV),
	);
	assert.equal(code, 1);
	assert.deepEqual(err, [fitWarning(OTHER_JEV)]);
	assert.doesNotMatch(out.join("\n"), /warning:/);
});

test("main prints no warning when Jev answers as the fitted model", async () => {
	const { out, err } = streams();
	await main(["typesafe"], piped("test-key"), answeringAs(FITTED_ON));
	assert.deepEqual(err, []);
	assert.match(out.join("\n"), /^work agreement /m);
});

test("main exits 0 with the warning when every case agrees under another model", async () => {
	const { err } = streams();
	const cases: Case[] = readFileSync(
		new URL("../calibration.jsonl", import.meta.url),
		"utf8",
	)
		.trim()
		.split("\n")
		.map((l) => JSON.parse(l));
	const labels = new Map(cases.map((c) => [c.description, c]));
	const sure = (level: number) =>
		score(
			...([0, 1, 2].map((l) => (l === level ? 0.98 : 0.01)) as [
				number,
				number,
				number,
			]),
		);
	const fetchFn = async (_url: string, init: RequestInit = {}) => {
		const c = labels.get(JSON.parse(String(init.body)).state.description);
		const reply = {
			model: OTHER_JEV,
			answers: {
				tier: sure(c?.expected ?? 0),
				work: sure(c?.work ?? 0),
				...YES,
			},
		};
		return new Response(JSON.stringify(reply), {
			headers: { "content-type": "application/json" },
		});
	};
	assert.equal(await main(["typesafe"], piped("test-key"), fetchFn), 0);
	assert.deepEqual(err, [fitWarning(OTHER_JEV)]);
});
