import { nonEmpty } from "#utils/text.ts";

export const BUDGET_CHARS = 12000;
export const ROLE_CAP = 500;
export const NO_DESCRIPTION = "An agent with no description.";
// Calibration input, like the tier and work texts: only a recalibration changes it, never a harness rewording its agent.
export const FIXED_ROLE =
	"General-purpose agent for researching complex questions, searching for code, and executing multi-step tasks. When you are searching for a keyword or file and are not confident that you will find the right match in the first few tries use this agent to perform the search for you.";
export const OMISSION_MARKER = "\n[middle of the brief omitted]\n";

const HEAD_SHARE = 2 / 3;
const CONTEXT_CAP_CHARS = 3000;
const CONTEXT_MIN_CHARS = 500;
const CONTEXT_LABEL = "\n\nBatch context:\n";

const PEM_LABEL = "[ A-Z0-9_-]{0,100}PRIVATE KEY(?: BLOCK)?-----";
const AWS_ID = "(?:A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}(?![A-Za-z0-9])";

export type Redaction = {
	readonly name: string;
	readonly pattern: RegExp;
	readonly replacement: string;
};

// HTTP authentication schemes, after which the rest of the header line is the credential.
const AUTH_SCHEMES = [
	"AWS4-HMAC-SHA256",
	"ApiKey",
	"Basic",
	"Bearer",
	"Concealed",
	"Digest",
	"DPoP",
	"GNAP",
	"HOBA",
	"Mutual",
	"Negotiate",
	"NTLM",
	"OAuth",
	"PrivateToken",
	"SCRAM-SHA-1",
	"SCRAM-SHA-256",
	"Token",
	"vapid",
].join("|");
const QUOTES = ['"', "'", "`"];
const OPEN_QUOTE = `[${QUOTES.join("")}]?`;
const AUTH_NAME = "\\bAuthorization";
const AUTH_SIGN = "\\s*[:=]\\s*";
const AUTH_HEAD = `${AUTH_NAME}["']?${AUTH_SIGN}`;
const AUTH_SCHEME = `(?:${AUTH_SCHEMES})[ \\t]+`;
// A credential inside quotes ends at the first unescaped quote of the same kind, or at the end of its line.
// Quotes that hold nothing leave the credential after them, and a template with more than a name in it can hold quotes of its own, so both take the mask to the end of the line.
const quotedCredential = (quote: string) => {
	const opened = `(?<=${quote}(?:${AUTH_NAME}${AUTH_SIGN})?${AUTH_SCHEME})`;
	const whole = `(?=[^\\s${quote}])(?![^${quote}\\n]*\\$\\{(?![A-Za-z0-9_.]+\\}))`;
	const run = `[^${quote}\\\\\\n]*`;
	return `${opened}${whole}${run}(?:\\\\.${run})*`;
};

const SECRET_NAME =
	"(?:[A-Za-z0-9_]*(?:KEY|TOKEN|SECRET|PASS(?:WORD|PHRASE))|(?:[A-Za-z0-9_]*_)?(?:PASS(?:WD)?|PWD))";
const SECRET_FLAG =
	"--?[A-Za-z0-9_-]*(?:key|token|secret|pass(?:word|phrase|wd)?|pwd)";
const FLAG_START = "(?<![A-Za-z0-9_-])";
// Each operator is read whole, so no part of one is masked in place of the value. An arrow assigns only when the name or the value is quoted: "token => verify(token)" is a function.
const ASSIGNMENT = `(?:["']\\s*=>|\\s*=>(?=\\s*["'])|["']?\\s*(?::=|:(?!=)|={1,3}(?![=>])))`;
// "key" or "pass" after another word is prose, as in "Primary key: user_id". After one of these words it names a secret.
const KEY_KINDS = [
	"api",
	"access",
	"secret",
	"private",
	"auth",
	"account",
	"encryption",
	"signing",
	"master",
	"license",
	"root",
	"admin",
	"db",
	"database",
	"ssh",
].join("|");
const AFTER_PROSE_WORD = `(?<=[A-Za-z][ \\t])(?<!\\b(?:${KEY_KINDS})[ \\t])`;
const SECRET_LOOK = "(?=\\S*[0-9])(?=\\S*[A-Za-z])\\S{6,}";
// Prose sets a space after the sign and quotes nothing. "PASS=x" and "pass = \"x\"" are code.
const PROSE_ASSIGNMENT = `${AFTER_PROSE_WORD}(?:key|pass)["']?(?::| =)(?=\\s)(?!\\s*(?:["']|${SECRET_LOOK}))`;
// The words that open the note condense writes for a block. The note is no value.
const NOTE_START = "[an exact block of ";
const VALUE = `(?!\\${NOTE_START})(?:"[^"\\n]*"?|'[^'\\n]*'?|[^\\s"']+)`;
const SECRET_VALUE = `(?!${SECRET_NAME}["']?\\s*[=:]|(?:${SECRET_FLAG}|-p)[ \\t])${VALUE}`;

// Each prefix ends in the whole run of its token's alphabet, so a longer token is masked whole.
export const TOKEN_PREFIXES: Readonly<Record<string, string>> = {
	"GitHub token": "gh[pousr]_[A-Za-z0-9]{36,}",
	"GitHub fine-grained token": "github_pat_[A-Za-z0-9_]{22,}",
	"GitLab token": "glpat-[A-Za-z0-9_-]{20,}",
	"Slack token": "xox[abeoprs]-[A-Za-z0-9-]{10,}",
	"Slack app token": "xapp-\\d-[A-Za-z0-9-]{10,}",
	"Slack webhook":
		"hooks\\.slack\\.com/(?:services|workflows|triggers)/[A-Za-z0-9+/]{20,}",
	"AWS access key id": AWS_ID,
	"Google API key": "AIza[A-Za-z0-9_-]{35,}",
	"Stripe key": "[rs]k_(?:live|test|prod)_[A-Za-z0-9]{10,}",
	"npm token": "npm_[A-Za-z0-9]{36,}",
	"Hugging Face token": "hf_[A-Za-z]{34,}",
	"PyPI token": "pypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,}",
	"Perplexity API key": "pplx-[A-Za-z0-9]{48,}",
};

const PEM: Redaction = {
	name: "PEM private key",
	pattern: new RegExp(
		`-----BEGIN${PEM_LABEL}(?:(?:[^-]|-(?!----))*-----END${PEM_LABEL}|(?:(?:\\s|\\\\[rn])+[A-Za-z0-9+/=]{16,})*)`,
		"gi",
	),
	replacement: "***",
};

// The task text goes to a third party, and nothing marks which strings are secrets, so redaction matches shapes.
// docs/providers.md#the-task-text lists these shapes: change it with this table.
// A rule that can fail after a long scan starts where the token's own alphabet does not precede it. Every gap is bounded or ends at a delimiter its own class excludes, so each rule runs in linear time.
// These orders keep a secret from leaking, and a test pins each. The AWS secret rule runs before the token prefixes, which would mask the id it needs.
// The PEM rule runs before the name and flag rules, which would eat the header after "key:" or "--key" and leave the body. The Bearer rule runs before the password, name, flag and -p rules, which would mask the word Bearer and leave the token.
// The name rule runs before the flag rule, which would mask the "=" of "--pass = x" and leave the value.
// A value never starts another secret's name or flag, so the last value of a run is the one masked.
export const REDACTIONS: readonly Redaction[] = [
	PEM,
	{
		name: "URL credentials",
		pattern:
			/(?<![a-z0-9+.-])([a-z][a-z0-9+.-]{0,30}:\/\/)[^\s:@/?#'"]*:[^\s/?#'"]+@/gi,
		replacement: "$1***@",
	},
	{
		name: "Authorization header",
		pattern: new RegExp(
			`(${AUTH_HEAD}${OPEN_QUOTE}${AUTH_SCHEME})(?:${QUOTES.map(quotedCredential).join("|")}|[^\\n]*)|(${AUTH_HEAD}${OPEN_QUOTE})[A-Za-z0-9._~+/=-]{16,}`,
			"gi",
		),
		replacement: "$1$2***",
	},
	{
		name: "AWS secret",
		pattern: new RegExp(
			`((?<![A-Za-z0-9])${AWS_ID}[^\\n]{0,100}?)(?<![A-Za-z0-9+/])[A-Za-z0-9+/]{40}(?![A-Za-z0-9+/=])`,
			"g",
		),
		replacement: "$1***",
	},
	{
		name: "JSON Web Token",
		pattern:
			/(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{8,}={0,2}\.ey[A-Za-z0-9_-]{8,}={0,2}\.[A-Za-z0-9_-]*/g,
		replacement: "***",
	},
	{
		name: "token prefixes",
		pattern: new RegExp(
			`(?<![A-Za-z0-9])(?:${Object.values(TOKEN_PREFIXES).join("|")})`,
			"g",
		),
		replacement: "***",
	},
	{
		name: "Bearer token",
		pattern: /Bearer\s+[A-Za-z0-9._~+/=-]+/gi,
		replacement: "Bearer ***",
	},
	{ name: "sk- key", pattern: /\bsk-[A-Za-z0-9_-]{8,}/g, replacement: "***" },
	{
		name: "curl user",
		pattern:
			/((?<!\S)(?:-[A-Za-z]{0,8}u|--(?:proxy-)?user)(?:\s+|=)?)(?:"[^"\n:]*:[^"\n]*"|'[^'\n:]*:[^'\n]*'|[^\s"':]+:[^\s"']+)/g,
		replacement: "$1***",
	},
	{
		name: "password is",
		pattern: new RegExp(
			`\\b(pass(?:word|phrase)|passwd)(\\s+(?:is|was)(?::\\s*|\\s+))${VALUE}`,
			"gi",
		),
		replacement: "$1$2***",
	},
	{
		name: "secret name",
		pattern: new RegExp(
			`\\b(?!${PROSE_ASSIGNMENT})(${SECRET_NAME})(${ASSIGNMENT}\\s*)${SECRET_VALUE}`,
			"gi",
		),
		replacement: "$1$2***",
	},
	{
		name: "secret flag",
		pattern: new RegExp(
			`(${FLAG_START}${SECRET_FLAG}[ \\t]+)${SECRET_VALUE}`,
			"gi",
		),
		replacement: "$1***",
	},
	{
		name: "password -p",
		pattern: new RegExp(`(${FLAG_START}-p[ \\t]+)${SECRET_VALUE}`, "g"),
		replacement: "$1***",
	},
];

// A fence opens at a run of three or more backticks or tildes that no fence character precedes, and its info string runs to the end of the line.
// A backtick info string holds no backtick (CommonMark 0.31.2, 4.5).
const FENCE_OPENER = /(?<![`~])(?:(`{3,})[^\n`]*|(~{3,})[^\n~]*)\n/g;
// A closing line holds a run of fence characters after at most three spaces, then only spaces or tabs.
const FENCE_CLOSER = /^ {0,3}(`{3,}|~{3,})[ \t]*\r?$/;
// An opener after an indent of four columns or a list marker belongs to a list item, where the closer's indent depends on the item. It takes a closer at any indent.
const NESTED_LEAD =
	/^(?: {4}| {0,3}\t|[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t])[ \t]*$/;
const NESTED_CLOSER = /^[ \t]*(`{3,}|~{3,})[ \t]*\r?$/;

// Masking runs on the full text, so a cut can never split a secret into an unmasked piece.
export function prepareBrief(text: string, budget = BUDGET_CHARS): string {
	const masked = mask(text);
	if (masked.length <= budget) return masked;
	const kept = budget - OMISSION_MARKER.length;
	const head = Math.floor(kept * HEAD_SHARE);
	const tail = kept - head;
	return `${masked.slice(0, head)}${OMISSION_MARKER}${masked.slice(masked.length - tail)}`;
}

// Condensing runs before the rules, because they must not read a fence as a value.
// The PEM rule also runs before condensing, because a fence can hold the BEGIN line alone, and condensing would take it from the body outside.
const mask = (text: string) =>
	redact(condense(redact(text, [PEM])), REDACTIONS);

function condense(text: string): string {
	return condenseFences(text).replace(/\n{3,}/g, "\n\n");
}

// A block closes at the first later line whose run has the opener's character and at least its length; a shorter run, or a run with text after it, is content.
// The longest closer at or after each line is known up front, so an opener with no closer is skipped at once and a block's lines are read once: the pass is linear.
function condenseFences(text: string): string {
	const lines = text.split("\n");
	const starts: number[] = [];
	let offset = 0;
	for (const line of lines) {
		starts.push(offset);
		offset += line.length + 1;
	}
	const plain = closersOf(lines, FENCE_CLOSER);
	const nested = closersOf(lines, NESTED_CLOSER);
	const opener = new RegExp(FENCE_OPENER);
	let out = "";
	let kept = 0;
	let line = 0;
	for (let open = opener.exec(text); open; open = opener.exec(text)) {
		const run = open[1] ?? open[2] ?? "";
		const first = open.index + open[0].length;
		while ((starts[line] ?? Number.POSITIVE_INFINITY) < first) line++;
		const char = run.startsWith("`") ? "`" : "~";
		const lead = text.slice(starts[line - 1], open.index);
		const { runs, longest } = NESTED_LEAD.test(lead) ? nested : plain;
		if ((longest[char][line] ?? 0) < run.length) continue;
		let close = line;
		while (!closes(runs[close] ?? "", run)) close++;
		const count = close - line;
		out += `${text.slice(kept, open.index)}${NOTE_START}${count} ${count === 1 ? "line" : "lines"} is given verbatim]`;
		kept = (starts[close] ?? 0) + (lines[close]?.length ?? 0);
		opener.lastIndex = kept;
	}
	return out + text.slice(kept);
}

function closersOf(lines: readonly string[], closer: RegExp) {
	const runs = lines.map((line) => closer.exec(line)?.[1] ?? "");
	return {
		runs,
		longest: { "`": longestAfter(runs, "`"), "~": longestAfter(runs, "~") },
	};
}

const closes = (closer: string, opener: string) =>
	closer.startsWith(opener.charAt(0)) && closer.length >= opener.length;

function longestAfter(runs: readonly string[], char: string): number[] {
	const longest = new Array<number>(runs.length + 1).fill(0);
	for (let k = runs.length - 1; k >= 0; k--) {
		const run = runs[k] ?? "";
		longest[k] = Math.max(
			longest[k + 1] ?? 0,
			run.startsWith(char) ? run.length : 0,
		);
	}
	return longest;
}

function redact(text: string, rules: readonly Redaction[]): string {
	return rules.reduce(
		(t, { pattern, replacement }) => t.replace(pattern, replacement),
		text,
	);
}

// The context goes after the task and never takes room from it. The label counts against the budget, so prepareBrief's own cut leaves the joined text whole.
export function buildPrompt(task: string, context: string): string {
	const brief = prepareBrief(task);
	const budget = Math.min(
		BUDGET_CHARS - brief.length - CONTEXT_LABEL.length,
		CONTEXT_CAP_CHARS,
	);
	if (context === "" || budget < CONTEXT_MIN_CHARS) return brief;
	return `${brief}${CONTEXT_LABEL}${prepareBrief(context, budget)}`;
}

/**
 * Returns the context unchanged when it is text with a non-blank character, and
 * an empty string for anything else. Never throws.
 */
export function contextText(context: unknown): string {
	return typeof context === "string" && nonEmpty(context) !== undefined
		? context
		: "";
}

/**
 * Returns a description as one condensed and masked line of at most ROLE_CAP characters, and
 * an empty string for anything that is not text with a non-blank character.
 * Masking runs before the cut, and the cut drops a lone high surrogate so no
 * half of a pair is sent. Never throws.
 */
export function descriptionText(description: unknown): string {
	if (typeof description !== "string") return "";
	const text = mask(description).replace(/\s+/g, " ").trim();
	const cut = text.slice(0, ROLE_CAP);
	return /[\uD800-\uDBFF]$/.test(cut) && text.length > ROLE_CAP
		? cut.slice(0, -1)
		: cut;
}

export function roleText(description: unknown): string {
	return descriptionText(description) || NO_DESCRIPTION;
}

declare const masked: unique symbol;
/**
 * The state the scoring model reads. Only routingState builds one, so no caller can send a
 * field it forgot to mask.
 */
export type RoutingState = {
	readonly role: string;
	readonly description: string;
	readonly task: string;
	readonly [masked]: true;
};

/**
 * Builds the routing state from raw text: the role through roleText, the
 * description through descriptionText and the task with its context through
 * buildPrompt. A fixed role comes back as it is. Never throws.
 */
export function routingState(raw: {
	readonly role: unknown;
	readonly description: unknown;
	readonly task: string;
	readonly context?: string;
}): RoutingState {
	return {
		role: roleText(raw.role),
		description: descriptionText(raw.description),
		task: buildPrompt(raw.task, raw.context ?? ""),
	} as RoutingState;
}
