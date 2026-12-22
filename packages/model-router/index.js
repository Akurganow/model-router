// src/core/output/reasons.ts
var CALLER_EFFORT = "caller effort";
var CONFIG_EFFORT = "config effort";
var SUBAGENT_MODEL_SET = "subagent model set";
var UNREADABLE = "settings unreadable";
var KEY_UNSET = "key unset";
var BAD_REPLY = "bad reply";
var TIMEOUT = "timeout";
var FAILED = "failed";
var NETWORK_ERROR = "network error";
var httpStatus = (status) => `HTTP ${status}`;
var CANCELLED = "cancelled";
var outsideCoreScope = (id) => `${id} is outside the core scope`;
var agentDiscoveryFailed = (id) => `${id} agent discovery failed`;
var agentUnknown = (id) => `${id} agent unknown`;
var setsOwnModel = (id) => `${id} sets its own model`;
var notValid = (setting) => `${setting} not valid: run setup`;
var noUsAddress = (provider) => `no US-only address for ${provider}: run setup`;
var failedAttemptText = (f) => `${f.holder} ${f.reason}`;

// src/core/output/line.ts
var LINE_PREFIX = "model-router ";
var pinnedLine = (level, target) => `L${level} ${target}`;
function routedLine({
  level,
  target,
  effort,
  probabilities,
  suffix
}) {
  const effortSegment = effort === void 0 ? "" : ` \xB7 ${effort}`;
  return `${pinnedLine(level, target)}${effortSegment} \xB7 p=${probabilities}${suffix}`;
}
var SKIPPED_PREFIX = "skipped, ";
var skippedLine = (reason) => `${SKIPPED_PREFIX}${reason}`;
var PROBABILITY_DIGITS = 2;
var formatProbability = (p) => p.toFixed(PROBABILITY_DIGITS);
var isCount = (v) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
function decisionSuffix({
  holder,
  model,
  inputTokens,
  outputTokens,
  failed
}) {
  return ` \xB7 ${holder}` + (model ? ` ${model}` : "") + (isCount(inputTokens) && isCount(outputTokens) ? ` \xB7 ${inputTokens}/${outputTokens} tok` : "") + (failed ? ` \xB7 ${failedAttemptText(failed)}` : "");
}

// src/core/scoring/limit.ts
var ROUTING_LIMIT_MS = 1e4;
var LIMIT_REACHED = /* @__PURE__ */ Symbol("routing limit reached");
function abortCategory(signal) {
  return signal.reason === LIMIT_REACHED ? TIMEOUT : CANCELLED;
}
function limitSignal(ms, clock, parent) {
  const controller = new AbortController();
  const { signal } = controller;
  const disarmed = { signal, disarm: () => void 0 };
  if (ms <= 0) {
    controller.abort(LIMIT_REACHED);
    return disarmed;
  }
  if (parent?.aborted) {
    controller.abort(parent.reason);
    return disarmed;
  }
  const timer = clock.after(ms, () => controller.abort(LIMIT_REACHED));
  const onParentAbort = () => controller.abort(parent?.reason);
  parent?.addEventListener("abort", onParentAbort, { once: true });
  return {
    signal,
    disarm: () => {
      parent?.removeEventListener("abort", onParentAbort);
      timer.cancel();
    }
  };
}
async function raceDeadline(work2, deadlineMs, clock, parent) {
  try {
    const { signal, disarm } = limitSignal(deadlineMs, clock, parent);
    try {
      return await new Promise((settle) => {
        const onAbort = () => settle(void 0);
        signal.addEventListener("abort", onAbort, { once: true });
        if (signal.aborted) onAbort();
        work2(signal).then(settle, () => settle(void 0));
      });
    } finally {
      try {
        disarm();
      } catch {
      }
    }
  } catch {
    return void 0;
  }
}

// src/core/scoring/handler-deadline.ts
var HANDLER_MARGIN_MS = 2e3;
var MIN_DEADLINE_MS = 1e3;
var MIN_TIMEOUT_MS = MIN_DEADLINE_MS + HANDLER_MARGIN_MS;
var deadlineFor = (timeout) => Math.min(ROUTING_LIMIT_MS, timeout - HANDLER_MARGIN_MS);

// src/utils/clock.ts
var realClock = {
  after: (ms, fn) => {
    const timer = setTimeout(fn, ms);
    return { cancel: () => clearTimeout(timer) };
  }
};

// src/utils/text.ts
var nonEmpty = (value) => {
  const text = typeof value === "string" ? value.trim() : "";
  return text === "" ? void 0 : text;
};
var textOf = (value) => {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return plainText(value);
  }
};
function plainText(value) {
  try {
    return String(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}

// src/utils/guards.ts
var isRecord = (v) => typeof v === "object" && v !== null;
var isPlainObject = (value) => {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};
var isSet = (v) => typeof v === "string" ? nonEmpty(v) !== void 0 : v !== void 0 && v !== null;

// src/core/brief/brief-text.ts
var BRIEF_TEXT = "When model-router routes a subagent, it picks the model from this brief. Say what is already decided. If nothing is left to decide, say that nothing is; otherwise name what you leave to the subagent.";

// src/adapters/openclaw/brief-text.ts
var PROMPT_HOOK = "before_prompt_build";
var CHILD_KEY = /^(?:agent:[^:]*:)?(?:subagent|acp):/i;
var appendBriefText = async (_, ctx) => CHILD_KEY.test(ctx?.sessionKey ?? "") ? void 0 : { appendSystemContext: BRIEF_TEXT };

// src/core/decision/slots.ts
var SLOTS = ["small", "middle", "large"];
var slotForLevel = (level) => SLOTS[level];
var slotSetting = (slot) => `${slot}_model`;
var SLOT_SETTINGS = SLOTS.map(slotSetting);
var slotRecord = (make) => Object.fromEntries(SLOTS.map((slot) => [slot, make(slot)]));
var slotState = (model) => model === void 0 ? { state: "unset" } : { state: "set", model };
function pickModel(level, state) {
  const slot = slotForLevel(level);
  return state.state === "set" ? { slot, model: state.model, target: state.model } : { slot, model: void 0, target: `${slot} model unset` };
}
var slotLine = (name, shown) => `${name}: ${shown ?? "unset"}`;

// src/core/providers/provider.ts
var PROVIDERS = [
  "typesafe",
  "openai",
  "google",
  "perplexity"
];
var KEY_HOLDERS = [...PROVIDERS, "openrouter"];
var GATEWAYS = [
  "direct",
  "auto",
  "openrouter-first",
  "openrouter",
  "direct-us",
  "openrouter-us"
];
var KEY_VARIABLES = {
  typesafe: "TYPESAFE_API_KEY",
  openai: "OPENAI_API_KEY",
  google: "GEMINI_API_KEY",
  perplexity: "PERPLEXITY_API_KEY",
  openrouter: "OPENROUTER_API_KEY"
};
var KEY_FIELDS = {
  typesafe: "api_key",
  openai: "openai_api_key",
  google: "google_api_key",
  perplexity: "perplexity_api_key",
  openrouter: "openrouter_api_key"
};
var FIRST_ATTEMPT_TIMEOUT_MS = 5e3;
var GATEWAY_PATHS = {
  direct: ["direct"],
  auto: ["direct", "openrouter"],
  "openrouter-first": ["openrouter", "direct"],
  openrouter: ["openrouter"],
  // A US-only value holds its one path: a second attempt on another host would break its promise.
  "direct-us": ["direct-us"],
  "openrouter-us": ["openrouter-us"]
};
var modelOfChoice = (choice) => {
  const storedModel = choice.models?.[choice.provider];
  return typeof storedModel === "string" ? { storedModel } : {};
};
var PATH_RULES = {
  direct: { key: "provider", names: "as-written" },
  openrouter: { key: "openrouter", names: "openrouter" },
  "direct-us": { key: "provider", names: "as-written" },
  "openrouter-us": { key: "openrouter", names: "openrouter" }
};
var holderOf = (provider, path) => {
  const { key } = PATH_RULES[path];
  return key === "provider" ? provider : key;
};
var steps = (choice) => GATEWAY_PATHS[choice.gateway].map((path) => ({
  provider: choice.provider,
  path,
  holder: holderOf(choice.provider, path)
}));
var holders = (choice) => "skipped" in choice ? [] : steps(choice).map((step) => step.holder);
function collectKeysSync(choice, lookup) {
  const keys = {};
  for (const holder of holders(choice)) {
    const key = lookup(holder);
    if (key !== void 0) keys[holder] = key;
  }
  return keys;
}
function plan(choice, keys) {
  const attempts = [];
  for (const step of steps(choice)) {
    const key = keys[step.holder];
    if (key) attempts.push({ ...step, key, ...modelOfChoice(choice) });
  }
  return attempts.map(
    (attempt, i) => i < attempts.length - 1 ? { ...attempt, timeout: FIRST_ATTEMPT_TIMEOUT_MS, retries: 0 } : attempt
  );
}

// src/core/parts/part.ts
var LEVELS = [0, 1, 2];
var fromMiddle = (down, up) => (p) => {
  const low = p[0] > down * p[1];
  const high = p[2] > up * p[1];
  if (low && high) return p[0] > p[2] ? 0 : p[2] > p[0] ? 2 : 1;
  return low ? 0 : high ? 2 : 1;
};
var yesNoQuestions = (parts) => parts.flatMap((part) => part.yesNo?.questions ?? []);
var levelOf = (part, probabilities, yes) => part.pick(part.yesNo ? part.yesNo.weigh(probabilities, yes) : probabilities);

// src/core/scoring/failure.ts
var ABORTED = { failure: "aborted" };
var TIMED_OUT = { failure: "timed out" };
var NETWORK = { failure: "network" };
var MALFORMED = { failure: "malformed" };
var UNKNOWN = { failure: "unknown" };
var FALLBACK_STATUSES = /* @__PURE__ */ new Set([
  401,
  402,
  403,
  404,
  408,
  429
]);
var SERVER_ERRORS = { min: 500, max: 599 };
var OK = { min: 200, max: 299 };
var isSuccess = (status) => status >= OK.min && status <= OK.max;
var isServerError = (status) => status >= SERVER_ERRORS.min && status <= SERVER_ERRORS.max;
var isFailure = (value) => Object.hasOwn(value, "failure");
function skipText(failure2, aborted) {
  switch (failure2.failure) {
    case "aborted":
      return aborted;
    case "timed out":
      return TIMEOUT;
    case "network":
      return NETWORK_ERROR;
    case "status":
      return httpStatus(failure2.status);
    case "malformed":
      return BAD_REPLY;
    case "unknown":
      return FAILED;
  }
}
function fallsBack(failure2) {
  switch (failure2.failure) {
    case "timed out":
    case "network":
      return true;
    case "status":
      return FALLBACK_STATUSES.has(failure2.status) || isServerError(failure2.status);
    case "aborted":
    case "malformed":
    case "unknown":
      return false;
  }
}

// src/core/scoring/formats/shared.ts
var stateText = (state) => JSON.stringify(state);
var questionMap = (parts, noul = (question) => question) => Object.fromEntries([
  ...parts.map((p) => [p.key, p.question]),
  ...yesNoQuestions(parts).map((q) => [q.key, noul(q.question)])
]);
var count = (v) => typeof v === "number" ? v : null;
var usageNamed = (input, output) => (usage) => {
  if (!isRecord(usage)) return void 0;
  return {
    input_tokens: count(usage[input]),
    output_tokens: count(usage[output])
  };
};
var isProbability = (p) => typeof p === "number" && p >= 0 && p <= 1;
function levelProbabilities(p0, p1, p2) {
  if (!isProbability(p0) || !isProbability(p1) || !isProbability(p2))
    return void 0;
  return { 0: p0, 1: p1, 2: p2 };
}
var mapAnswer = (answers, key) => {
  const a = isRecord(answers) ? answers[key] : void 0;
  if (!isRecord(a)) return void 0;
  const { type, probabilities } = a;
  if (type !== "score" || !isRecord(probabilities)) return void 0;
  if (Object.keys(probabilities).length !== LEVELS.length) return void 0;
  const { 0: p0, 1: p1, 2: p2 } = probabilities;
  return levelProbabilities(p0, p1, p2);
};
var mapYes = (answers, key) => {
  const a = isRecord(answers) ? answers[key] : void 0;
  const { type, noul } = isRecord(a) ? a : {};
  return type === "noul" && isProbability(noul) ? noul : void 0;
};
function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return void 0;
  }
}
var replyReader = (probabilitiesOf, yesOf, usageOf) => (parts, text) => {
  const reply = parseJson(text);
  const { answers, model, usage } = isRecord(reply) ? reply : {};
  const pairs = [];
  for (const part of parts) {
    const probabilities = probabilitiesOf(answers, part.key);
    if (!probabilities) return MALFORMED;
    pairs.push([part, probabilities]);
  }
  const yes = {};
  for (const { key } of yesNoQuestions(parts)) {
    const answer = yesOf(answers, key);
    if (answer === void 0) return MALFORMED;
    yes[key] = answer;
  }
  return { answers: pairs, yes, model, usage: usageOf(usage) };
};

// src/core/scoring/formats/gemini-decisions.ts
var googleNoul = ({ type, instructions, criteria }) => ({
  type,
  instructions,
  criteria: {
    true_description: criteria.true,
    false_description: criteria.false
  }
});
var GEMINI_DECISIONS = {
  body: (parts, state, model) => JSON.stringify({
    model,
    input: stateText(state),
    questions: questionMap(parts, googleNoul)
  }),
  read: replyReader(
    mapAnswer,
    mapYes,
    usageNamed("total_input_tokens", "total_output_tokens")
  )
};

// src/core/scoring/formats/openrouter-decisions.ts
var OPENROUTER_DECISIONS = {
  body: (parts, state, model) => JSON.stringify({
    state: stateText(state),
    model,
    questions: questionMap(parts)
  }),
  read: replyReader(
    mapAnswer,
    mapYes,
    usageNamed("input_tokens", "output_tokens")
  )
};

// src/core/scoring/provider-module.ts
var BEARER = { name: "Authorization", prefix: "Bearer " };

// src/core/scoring/provider-modules/google.ts
var GOOGLE_KEY = { name: "x-goog-api-key", prefix: "" };
var DIRECT = {
  url: "https://generativelanguage.googleapis.com/v1beta/decisions",
  format: GEMINI_DECISIONS,
  model: "gemini-decision-1",
  keyHeader: GOOGLE_KEY
};
var OPENROUTER = {
  url: "https://openrouter.ai/api/alpha/decisions",
  format: OPENROUTER_DECISIONS,
  model: "google/gemini-decision-1",
  keyHeader: BEARER
};
var google = {
  vendor: "google",
  openrouterRoute: "decisions",
  openrouterNames: { "gemini-decision-1": "google/gemini-decision-1" },
  paths: {
    direct: DIRECT,
    openrouter: OPENROUTER,
    "openrouter-us": {
      ...OPENROUTER,
      url: "https://us.openrouter.ai/api/v1/decisions"
    }
  }
};

// src/core/scoring/formats/openai-decisions.ts
function namedItem(answers, key) {
  if (!Array.isArray(answers)) return void 0;
  const [item, ...others] = answers.filter(isRecord).filter(({ name }) => name === key);
  return others.length > 0 ? void 0 : item;
}
function listAnswer(answers, key) {
  const item = namedItem(answers, key);
  if (!item) return void 0;
  const { type, probabilities } = item;
  if (type !== "score" || !Array.isArray(probabilities)) return void 0;
  if (probabilities.length !== LEVELS.length) return void 0;
  const byValue = /* @__PURE__ */ new Map();
  for (const entry of probabilities) {
    if (!isRecord(entry)) return void 0;
    const { value, probability } = entry;
    byValue.set(value, probability);
  }
  return levelProbabilities(byValue.get(0), byValue.get(1), byValue.get(2));
}
function listYes(answers, key) {
  const { type, probability } = namedItem(answers, key) ?? {};
  return type === "predicate" && isProbability(probability) ? probability : void 0;
}
var predicate = ({ key, question }) => ({
  type: "predicate",
  name: key,
  instructions: `${question.instructions}
Yes means: ${question.criteria.true}
No means: ${question.criteria.false}`
});
var OPENAI_DECISIONS = {
  body: (parts, state, model) => JSON.stringify({
    model,
    input: stateText(state),
    questions: [
      ...parts.map(({ key, question }) => ({
        type: "score",
        name: key,
        instructions: question.instructions,
        levels: question.criteria.map((description, index) => ({
          label: String(index),
          description
        }))
      })),
      ...yesNoQuestions(parts).map(predicate)
    ]
  }),
  read: replyReader(
    listAnswer,
    listYes,
    usageNamed("input_tokens", "output_tokens")
  )
};

// src/core/scoring/provider-modules/openai.ts
var DIRECT2 = {
  url: "https://api.openai.com/v1/decisions",
  format: OPENAI_DECISIONS,
  model: "gpt-6-luna",
  keyHeader: BEARER
};
var OPENROUTER2 = {
  url: "https://openrouter.ai/api/alpha/decisions",
  format: OPENROUTER_DECISIONS,
  model: "openai/gpt-6-luna-decisions",
  keyHeader: BEARER
};
var openai = {
  vendor: "openai",
  openrouterRoute: "decisions",
  openrouterNames: { "gpt-6-luna": "openai/gpt-6-luna-decisions" },
  paths: {
    direct: DIRECT2,
    openrouter: OPENROUTER2,
    "direct-us": { ...DIRECT2, url: "https://us.api.openai.com/v1/decisions" },
    "openrouter-us": {
      ...OPENROUTER2,
      url: "https://us.openrouter.ai/api/v1/decisions"
    }
  }
};

// src/core/scoring/formats/system-one.ts
var SYSTEM_ONE = {
  body: (parts, state, model) => JSON.stringify({ state, model, questions: questionMap(parts) }),
  read: replyReader(
    mapAnswer,
    mapYes,
    usageNamed("input_tokens", "output_tokens")
  )
};

// src/core/scoring/provider-modules/perplexity.ts
var DIRECT3 = {
  url: "https://api.perplexity.ai/v1/decisions",
  format: SYSTEM_ONE,
  model: "pplx-decider-latest",
  keyHeader: BEARER
};
var OPENROUTER3 = {
  url: "https://openrouter.ai/api/alpha/decisions",
  format: OPENROUTER_DECISIONS,
  model: "perplexity/pplx-decider-v1.3:free",
  keyHeader: BEARER
};
var perplexity = {
  vendor: "perplexity",
  openrouterRoute: "decisions",
  // The aliases and the paid v1.3 slugs have no OpenRouter endpoint, so the aliases and the v1.3 ids map to the `:free` slugs.
  openrouterNames: {
    "pplx-decider-latest": "perplexity/pplx-decider-v1.3:free",
    "pplx-decider-v1.3": "perplexity/pplx-decider-v1.3:free",
    "pplx-decider-flash-latest": "perplexity/pplx-decider-flash-v1.3:free",
    "pplx-decider-flash-v1.3": "perplexity/pplx-decider-flash-v1.3:free",
    "pplx-decider-v1.2": "perplexity/pplx-decider-v1.2",
    "pplx-decider-flash-v1.2": "perplexity/pplx-decider-flash-v1.2"
  },
  paths: {
    direct: DIRECT3,
    openrouter: OPENROUTER3,
    "openrouter-us": {
      ...OPENROUTER3,
      url: "https://us.openrouter.ai/api/v1/decisions"
    }
  }
};

// src/core/scoring/provider-modules/typesafe.ts
var DIRECT4 = {
  url: "https://api.typesafe.ai/v1/systemone",
  format: SYSTEM_ONE,
  model: "jev-1.16.0",
  keyHeader: BEARER
};
var OPENROUTER4 = {
  url: "https://openrouter.ai/api/v1/systemone",
  format: SYSTEM_ONE,
  model: "typesafe/jev-1.16",
  keyHeader: BEARER
};
var typesafe = {
  vendor: "typesafe",
  openrouterRoute: "system-one",
  // Every known name has an entry, and OpenRouter's System One route maps these aliases itself.
  openrouterNames: {
    "jev-1.16.0": "typesafe/jev-1.16",
    "jev-latest": "jev-latest",
    "jev-preview": "jev-preview",
    "jev-1.14.0": "typesafe/jev-1.14",
    "jev-1.13.0": "typesafe/jev-1.13"
  },
  paths: {
    direct: DIRECT4,
    openrouter: OPENROUTER4,
    "direct-us": { ...DIRECT4, url: "https://api.us.typesafe.ai/v1/systemone" },
    "openrouter-us": {
      ...OPENROUTER4,
      url: "https://us.openrouter.ai/api/v1/systemone"
    }
  }
};

// src/core/scoring/provider-registry.ts
var MODULES = {
  typesafe,
  openai,
  google,
  perplexity
};
function nameOn(providerModule, path, stored) {
  if (PATH_RULES[path].names === "as-written") return stored;
  if (Object.hasOwn(providerModule.openrouterNames, stored))
    return providerModule.openrouterNames[stored] ?? stored;
  return providerModule.openrouterRoute === "system-one" ? stored : `${providerModule.vendor}/${stored}`;
}
function modelOf(provider, path, stored) {
  const providerModule = MODULES[provider];
  return stored === void 0 ? providerModule.paths[path].model : nameOn(providerModule, path, stored);
}
var hasOwnUsAddress = (provider) => MODULES[provider].paths["direct-us"] !== void 0;
function endpointOf(attempt) {
  if (!Object.hasOwn(MODULES, attempt.provider)) return void 0;
  const providerModule = MODULES[attempt.provider];
  if (!Object.hasOwn(providerModule.paths, attempt.path)) return void 0;
  const endpoint = providerModule.paths[attempt.path];
  if (endpoint === void 0) return void 0;
  const { storedModel } = attempt;
  return storedModel === void 0 ? endpoint : { ...endpoint, model: nameOn(providerModule, attempt.path, storedModel) };
}

// src/utils/error.ts
var errorText = (err) => err instanceof Error ? err.message : String(err);

// src/core/options/migrate.ts
var STEPS = [];
function migrate(stored) {
  let current = stored;
  const changes = [];
  for (const step of STEPS) {
    const done = step(current);
    if (done === void 0) continue;
    current = done.stored;
    changes.push(done.change);
  }
  return { stored: current, changes };
}

// src/core/options/models.ts
var JSON_CHARS = /["{}]/;
var providerOf = (name) => PROVIDERS.find((provider) => provider === name);
function accept(named, written, model) {
  const provider = providerOf(written.trim());
  const name = model.trim();
  if (provider === void 0 || name === "" || name.includes("/") || Object.hasOwn(named, provider))
    return false;
  named[provider] = name;
  return true;
}
function readObject(object) {
  const named = {};
  for (const [written, model] of Object.entries(object)) {
    if (typeof model !== "string") return { invalid: written.trim() };
    if (!accept(named, written, model))
      return { invalid: `${written.trim()}:${model.trim()}` };
  }
  return { models: named };
}
function repeatedKey(text) {
  const seen = /* @__PURE__ */ new Set();
  let at2 = 0;
  while (at2 < text.length) {
    if (text[at2] !== '"') {
      at2 += 1;
      continue;
    }
    let end = at2 + 1;
    while (end < text.length && text[end] !== '"')
      end += text[end] === "\\" ? 2 : 1;
    const token = text.slice(at2, end + 1);
    at2 = end + 1;
    while (/\s/.test(text[at2] ?? "")) at2 += 1;
    if (text[at2] !== ":") continue;
    const key = String(JSON.parse(token));
    if (seen.has(key)) return key;
    seen.add(key);
  }
  return void 0;
}
function parseJson2(text) {
  try {
    return JSON.parse(text);
  } catch {
    return void 0;
  }
}
function readOwnerForm(text) {
  if (text.startsWith("{") !== text.endsWith("}")) return { invalid: text };
  const inner = (text.startsWith("{") ? text.slice(1, -1) : text).trim();
  if (inner === "") return { models: {} };
  const named = {};
  for (const part of (inner.endsWith(",") ? inner.slice(0, -1) : inner).split(
    ","
  )) {
    const entry = part.trim();
    const colon = entry.indexOf(":");
    if (colon < 0 || JSON_CHARS.test(entry.slice(colon + 1)) || !accept(named, entry.slice(0, colon), entry.slice(colon + 1)))
      return { invalid: entry === "" ? text : entry };
  }
  return { models: named };
}
var isSilentModels = (stored) => stored === void 0 || stored === null || typeof stored === "string" && stored.trim() === "";
function readModels(stored) {
  if (isSilentModels(stored)) return { models: {} };
  if (isPlainObject(stored)) return readObject(stored);
  if (typeof stored !== "string") return { invalid: textOf(stored) };
  const text = stored.trim();
  if (text.startsWith("{")) {
    const parsed = parseJson2(text);
    if (isPlainObject(parsed)) {
      const read = readObject(parsed);
      if ("invalid" in read) return read;
      const repeated = repeatedKey(text);
      return repeated === void 0 ? read : { invalid: repeated };
    }
  }
  return readOwnerForm(text);
}

// src/core/options/scope.ts
var SCOPE_VALUES = ["core", "extended"];
var DEFAULT_SCOPE = SCOPE_VALUES[0];

// src/core/options/settings.ts
var VALUE_SETTINGS = ["provider", "gateway", "scope"];
var TOOL_NAME = "model_router_config";
var COMMAND_PREFIX = "model-router-";
var commandName = (setting) => `${COMMAND_PREFIX}${setting}`;
var TEXTS = {
  provider: {
    values: PROVIDERS,
    about: "whose model scores subagent tasks",
    question: "Which provider's model should score subagent tasks?",
    consequences: {
      typesafe: "Jev from TypeSafe",
      openai: "OpenAI's scoring model",
      google: "Google's scoring model",
      perplexity: "Perplexity's scoring model"
    }
  },
  gateway: {
    values: GATEWAYS,
    about: "how OpenRouter is used for the provider",
    question: "How should OpenRouter be used for the provider?",
    consequences: {
      direct: "the provider's own API only",
      auto: "the provider's own API, then OpenRouter if it fails",
      "openrouter-first": "OpenRouter, then the provider's own API if it fails",
      openrouter: "OpenRouter only",
      "direct-us": "the provider's own US-only API; typesafe and openai only",
      "openrouter-us": "OpenRouter's US-only API; needs a plan with in-region routing"
    }
  },
  scope: {
    values: SCOPE_VALUES,
    about: "which tasks the plugin routes",
    question: "Which tasks should the plugin route?",
    consequences: {
      core: "only the agents the README lists for core",
      extended: "also other agents, as the README lists"
    }
  }
};
var isValue = (setting, value) => TEXTS[setting].values.some((known) => known === value);
var isSilent = (stored) => typeof stored !== "string" || stored.trim() === "";
var valueFor = (setting, stored) => isSilent(stored) ? TEXTS[setting].values[0] : TEXTS[setting].values.find((value) => value === stored);
var readProvider = (stored) => PROVIDERS.find((provider) => provider === valueFor("provider", stored));
var readGateway = (stored) => GATEWAYS.find((gateway) => gateway === valueFor("gateway", stored));
var readScope = (stored) => SCOPE_VALUES.find((scope) => scope === valueFor("scope", stored));
var pairReason = (provider, via) => via === "direct-us" && !hasOwnUsAddress(provider) ? noUsAddress(provider) : void 0;
function settingsFrom(record) {
  const { provider: stored, gateway, scope, models } = record;
  const provider = readProvider(stored);
  if (provider === void 0) return { skipped: notValid("provider") };
  const via = readGateway(gateway);
  if (via === void 0) return { skipped: notValid("gateway") };
  const unserved = pairReason(provider, via);
  if (unserved !== void 0) return { skipped: unserved };
  const routed = readScope(scope);
  if (routed === void 0) return { skipped: notValid("scope") };
  const read = readModels(models);
  if ("invalid" in read) return { skipped: notValid("models") };
  return { provider, gateway: via, scope: routed, models: read.models };
}
var settingsOf = (stored) => settingsFrom(migrate(stored).stored);
var useOneOf = (setting) => `${setting}: use one of ${TEXTS[setting].values.join(", ")}`;
var unchanged = (setting, reason) => `${setting} unchanged: ${reason}`;
var unchangedBy = (setting, err) => unchanged(setting, errorText(err));
var alreadyValue = (value) => `already ${value}`;
var keyLine = (holder, state) => `${holder} key: ${state}`;
var PAGE_MAX = 4;
var PAGE_VALUES = PAGE_MAX - 1;
var valueLineFrom = (setting, record) => {
  const shown = record[setting];
  const value = valueFor(setting, shown);
  if (value === void 0)
    return `${setting}: ${String(shown)} (not valid: use one of ${TEXTS[setting].values.join(", ")})`;
  const { provider: stored, gateway } = record;
  const provider = readProvider(stored);
  const via = readGateway(gateway);
  const unserved = provider === void 0 || via === void 0 ? void 0 : pairReason(provider, via);
  if (unserved !== void 0 && setting !== "scope")
    return `${setting}: ${value} (${unserved})`;
  const settings = settingsFrom(record);
  if (setting === "gateway" && !("skipped" in settings))
    return `gateway: ${value} (${holders(settings).join(", then ")})`;
  return `${setting}: ${value}`;
};
var valueLine = (setting, stored) => valueLineFrom(setting, migrate(stored).stored);
var modelsLinesFrom = (record) => {
  const { models } = record;
  const shown = isSilentModels(models) ? "unset" : textOf(models);
  const read = readModels(models);
  if ("invalid" in read)
    return [`models: ${shown} (not valid: ${read.invalid})`];
  return [
    `models: ${shown}`,
    ...PROVIDERS.map(
      (provider) => `${provider} model: ${modelOf(provider, "direct", read.models[provider])} (OpenRouter: ${modelOf(provider, "openrouter", read.models[provider])})`
    )
  ];
};
var settingsReport = (stored, extra, keys) => {
  const { stored: record } = migrate(stored);
  const settings = settingsFrom(record);
  const keyLines = "skipped" in settings ? [] : holders(settings).map(
    (holder) => keyLine(holder, keys[holder] === void 0 ? "unset" : "set")
  );
  return [
    ...VALUE_SETTINGS.map((setting) => valueLineFrom(setting, record)),
    ...modelsLinesFrom(record),
    ...extra,
    ...keyLines
  ].join("\n");
};
var readOnlyToolDescription = (returned) => `Reads the plugin's settings. It returns ${returned.join(", ")}, and whether each key the settings allow is set. It changes nothing and never returns a key.`;
var TOOL_LABEL = "Model Router settings";
function describeCommand(setting) {
  const { about, values } = TEXTS[setting];
  return `Shows or changes ${about}: ${values.join(", ")}.`;
}
var COMMAND_DESCRIPTIONS = {
  provider: describeCommand("provider"),
  gateway: describeCommand("gateway"),
  scope: describeCommand("scope")
};

// src/adapters/openclaw/settings.ts
var PLUGIN_ID = "model-router-openclaw";
var pluginEntry = (config) => config?.plugins?.entries?.[PLUGIN_ID];
function withPluginSetting(draft, setting, value) {
  const plugins = draft.plugins ?? {};
  const entries = plugins.entries ?? {};
  const entry = entries[PLUGIN_ID] ?? {};
  const config = entry.config ?? {};
  config[setting] = value;
  draft.plugins = {
    ...plugins,
    entries: { ...entries, [PLUGIN_ID]: { ...entry, config } }
  };
}
function sources(live, pluginConfig) {
  return [pluginEntry(live)?.config, pluginConfig].filter(isRecord);
}
function firstText(from, field) {
  for (const settings of from) {
    const text = settings[field];
    if (!isSilent(text)) return text;
  }
  return void 0;
}
function firstModels(from) {
  for (const settings of from) {
    const { models } = settings;
    if (!isSilentModels(models)) return models;
  }
  return void 0;
}
function readLive(api) {
  try {
    return api.runtime.config.current();
  } catch {
    return void 0;
  }
}
function readSettings(live, pluginConfig) {
  const from = sources(live, pluginConfig);
  return {
    stored: {
      provider: firstText(from, "provider"),
      gateway: firstText(from, "gateway"),
      scope: firstText(from, "scope"),
      models: firstModels(from)
    },
    slots: slotRecord((slot) => nonEmpty(firstText(from, slotSetting(slot))))
  };
}
function readKeys(live, pluginConfig, choice, env) {
  const from = sources(live, pluginConfig);
  return collectKeysSync(
    choice,
    (holder) => nonEmpty(firstText(from, KEY_FIELDS[holder])) ?? nonEmpty(env[KEY_VARIABLES[holder]])
  );
}
function readState(api, env) {
  const config = readLive(api);
  const settings = readSettings(config, api.pluginConfig);
  const chosen = settingsOf(settings.stored);
  return {
    config,
    settings,
    chosen,
    keys: readKeys(config, api.pluginConfig, chosen, env)
  };
}

// src/adapters/openclaw/config.ts
var COMMAND_NAMES = VALUE_SETTINGS.map(commandName);
var ADMIN_SCOPE = "operator.admin";
var LINE_BREAK = "\n";
var NOT_OWNER = "only the owner can change it";
var TOOL_DESCRIPTION = readOnlyToolDescription([
  "the provider",
  "the gateway",
  "the scope",
  "the scoring models",
  "the three models"
]);
function readAll({ settings, keys }) {
  return settingsReport(
    settings.stored,
    SLOTS.map((slot) => slotLine(slotSetting(slot), settings.slots[slot])),
    keys
  );
}
var isOwner = (ctx) => ctx.senderIsOwner === true;
async function write(api, ctx, setting, value, stored) {
  try {
    await api.runtime.config.mutateConfigFile({
      afterWrite: { mode: "auto" },
      ...ctx.assertOwnerCurrent ? { writeOptions: { assertCurrent: ctx.assertOwnerCurrent } } : {},
      mutate: (draft) => withPluginSetting(draft, setting, value)
    });
    return valueLine(setting, { ...stored, [setting]: value });
  } catch (err) {
    return unchangedBy(setting, err);
  }
}
async function runCommand(api, env, ctx, setting) {
  const value = (ctx.args ?? "").trim();
  const { stored } = readState(api, env).settings;
  if (value === "") return valueLine(setting, stored);
  if (!isValue(setting, value)) return useOneOf(setting);
  if (!isOwner(ctx))
    return [unchanged(setting, NOT_OWNER), valueLine(setting, stored)].join(
      LINE_BREAK
    );
  if (stored[setting] === value) return unchanged(setting, alreadyValue(value));
  return write(api, ctx, setting, value, stored);
}
var textOf2 = (text) => ({
  content: [{ type: "text", text }]
});
function failure(err) {
  return `error: ${errorText(err)}`;
}
function registerConfigTool(api, env) {
  api.registerTool({
    name: TOOL_NAME,
    label: TOOL_LABEL,
    description: TOOL_DESCRIPTION,
    parameters: {
      type: "object",
      properties: {},
      additionalProperties: false
    },
    execute: async () => {
      try {
        return textOf2(readAll(readState(api, env)));
      } catch (err) {
        return textOf2(failure(err));
      }
    }
  });
}
function registerConfigCommands(api, env) {
  for (const setting of VALUE_SETTINGS)
    api.registerCommand({
      name: commandName(setting),
      description: COMMAND_DESCRIPTIONS[setting],
      acceptsArgs: true,
      requiredScopes: [ADMIN_SCOPE],
      handler: async (ctx) => {
        try {
          return { text: await runCommand(api, env, ctx, setting) };
        } catch (err) {
          return { text: failure(err) };
        }
      }
    });
}

// src/core/brief/brief.ts
var BUDGET_CHARS = 12e3;
var ROLE_CAP = 500;
var NO_DESCRIPTION = "An agent with no description.";
var FIXED_ROLE = "General-purpose agent for researching complex questions, searching for code, and executing multi-step tasks. When you are searching for a keyword or file and are not confident that you will find the right match in the first few tries use this agent to perform the search for you.";
var OMISSION_MARKER = "\n[middle of the brief omitted]\n";
var HEAD_SHARE = 2 / 3;
var CONTEXT_CAP_CHARS = 3e3;
var CONTEXT_MIN_CHARS = 500;
var CONTEXT_LABEL = "\n\nBatch context:\n";
var PEM_LABEL = "[ A-Z0-9_-]{0,100}PRIVATE KEY(?: BLOCK)?-----";
var AWS_ID = "(?:A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}(?![A-Za-z0-9])";
var AUTH_SCHEMES = [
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
  "vapid"
].join("|");
var QUOTES = ['"', "'", "`"];
var OPEN_QUOTE = `[${QUOTES.join("")}]?`;
var AUTH_NAME = "\\bAuthorization";
var AUTH_SIGN = "\\s*[:=]\\s*";
var AUTH_HEAD = `${AUTH_NAME}["']?${AUTH_SIGN}`;
var AUTH_SCHEME = `(?:${AUTH_SCHEMES})[ \\t]+`;
var quotedCredential = (quote) => {
  const opened = `(?<=${quote}(?:${AUTH_NAME}${AUTH_SIGN})?${AUTH_SCHEME})`;
  const whole = `(?=[^\\s${quote}])(?![^${quote}\\n]*\\$\\{(?![A-Za-z0-9_.]+\\}))`;
  const run = `[^${quote}\\\\\\n]*`;
  return `${opened}${whole}${run}(?:\\\\.${run})*`;
};
var SECRET_NAME = "(?:[A-Za-z0-9_]*(?:KEY|TOKEN|SECRET|PASS(?:WORD|PHRASE))|(?:[A-Za-z0-9_]*_)?(?:PASS(?:WD)?|PWD))";
var SECRET_FLAG = "--?[A-Za-z0-9_-]*(?:key|token|secret|pass(?:word|phrase|wd)?|pwd)";
var FLAG_START = "(?<![A-Za-z0-9_-])";
var ASSIGNMENT = `(?:["']\\s*=>|\\s*=>(?=\\s*["'])|["']?\\s*(?::=|:(?!=)|={1,3}(?![=>])))`;
var KEY_KINDS = [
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
  "ssh"
].join("|");
var AFTER_PROSE_WORD = `(?<=[A-Za-z][ \\t])(?<!\\b(?:${KEY_KINDS})[ \\t])`;
var SECRET_LOOK = "(?=\\S*[0-9])(?=\\S*[A-Za-z])\\S{6,}";
var PROSE_ASSIGNMENT = `${AFTER_PROSE_WORD}(?:key|pass)["']?(?::| =)(?=\\s)(?!\\s*(?:["']|${SECRET_LOOK}))`;
var NOTE_START = "[an exact block of ";
var VALUE = `(?!\\${NOTE_START})(?:"[^"\\n]*"?|'[^'\\n]*'?|[^\\s"']+)`;
var SECRET_VALUE = `(?!${SECRET_NAME}["']?\\s*[=:]|(?:${SECRET_FLAG}|-p)[ \\t])${VALUE}`;
var TOKEN_PREFIXES = {
  "GitHub token": "gh[pousr]_[A-Za-z0-9]{36,}",
  "GitHub fine-grained token": "github_pat_[A-Za-z0-9_]{22,}",
  "GitLab token": "glpat-[A-Za-z0-9_-]{20,}",
  "Slack token": "xox[abeoprs]-[A-Za-z0-9-]{10,}",
  "Slack app token": "xapp-\\d-[A-Za-z0-9-]{10,}",
  "Slack webhook": "hooks\\.slack\\.com/(?:services|workflows|triggers)/[A-Za-z0-9+/]{20,}",
  "AWS access key id": AWS_ID,
  "Google API key": "AIza[A-Za-z0-9_-]{35,}",
  "Stripe key": "[rs]k_(?:live|test|prod)_[A-Za-z0-9]{10,}",
  "npm token": "npm_[A-Za-z0-9]{36,}",
  "Hugging Face token": "hf_[A-Za-z]{34,}",
  "PyPI token": "pypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,}",
  "Perplexity API key": "pplx-[A-Za-z0-9]{48,}"
};
var PEM = {
  name: "PEM private key",
  pattern: new RegExp(
    `-----BEGIN${PEM_LABEL}(?:(?:[^-]|-(?!----))*-----END${PEM_LABEL}|(?:(?:\\s|\\\\[rn])+[A-Za-z0-9+/=]{16,})*)`,
    "gi"
  ),
  replacement: "***"
};
var REDACTIONS = [
  PEM,
  {
    name: "URL credentials",
    pattern: /(?<![a-z0-9+.-])([a-z][a-z0-9+.-]{0,30}:\/\/)[^\s:@/?#'"]*:[^\s/?#'"]+@/gi,
    replacement: "$1***@"
  },
  {
    name: "Authorization header",
    pattern: new RegExp(
      `(${AUTH_HEAD}${OPEN_QUOTE}${AUTH_SCHEME})(?:${QUOTES.map(quotedCredential).join("|")}|[^\\n]*)|(${AUTH_HEAD}${OPEN_QUOTE})[A-Za-z0-9._~+/=-]{16,}`,
      "gi"
    ),
    replacement: "$1$2***"
  },
  {
    name: "AWS secret",
    pattern: new RegExp(
      `((?<![A-Za-z0-9])${AWS_ID}[^\\n]{0,100}?)(?<![A-Za-z0-9+/])[A-Za-z0-9+/]{40}(?![A-Za-z0-9+/=])`,
      "g"
    ),
    replacement: "$1***"
  },
  {
    name: "JSON Web Token",
    pattern: /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{8,}={0,2}\.ey[A-Za-z0-9_-]{8,}={0,2}\.[A-Za-z0-9_-]*/g,
    replacement: "***"
  },
  {
    name: "token prefixes",
    pattern: new RegExp(
      `(?<![A-Za-z0-9])(?:${Object.values(TOKEN_PREFIXES).join("|")})`,
      "g"
    ),
    replacement: "***"
  },
  {
    name: "Bearer token",
    pattern: /Bearer\s+[A-Za-z0-9._~+/=-]+/gi,
    replacement: "Bearer ***"
  },
  { name: "sk- key", pattern: /\bsk-[A-Za-z0-9_-]{8,}/g, replacement: "***" },
  {
    name: "curl user",
    pattern: /((?<!\S)(?:-[A-Za-z]{0,8}u|--(?:proxy-)?user)(?:\s+|=)?)(?:"[^"\n:]*:[^"\n]*"|'[^'\n:]*:[^'\n]*'|[^\s"':]+:[^\s"']+)/g,
    replacement: "$1***"
  },
  {
    name: "password is",
    pattern: new RegExp(
      `\\b(pass(?:word|phrase)|passwd)(\\s+(?:is|was)(?::\\s*|\\s+))${VALUE}`,
      "gi"
    ),
    replacement: "$1$2***"
  },
  {
    name: "secret name",
    pattern: new RegExp(
      `\\b(?!${PROSE_ASSIGNMENT})(${SECRET_NAME})(${ASSIGNMENT}\\s*)${SECRET_VALUE}`,
      "gi"
    ),
    replacement: "$1$2***"
  },
  {
    name: "secret flag",
    pattern: new RegExp(
      `(${FLAG_START}${SECRET_FLAG}[ \\t]+)${SECRET_VALUE}`,
      "gi"
    ),
    replacement: "$1***"
  },
  {
    name: "password -p",
    pattern: new RegExp(`(${FLAG_START}-p[ \\t]+)${SECRET_VALUE}`, "g"),
    replacement: "$1***"
  }
];
var FENCE_OPENER = /(?<![`~])(?:(`{3,})[^\n`]*|(~{3,})[^\n~]*)\n/g;
var FENCE_CLOSER = /^ {0,3}(`{3,}|~{3,})[ \t]*\r?$/;
var NESTED_LEAD = /^(?: {4}| {0,3}\t|[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t])[ \t]*$/;
var NESTED_CLOSER = /^[ \t]*(`{3,}|~{3,})[ \t]*\r?$/;
function prepareBrief(text, budget = BUDGET_CHARS) {
  const masked = mask(text);
  if (masked.length <= budget) return masked;
  const kept = budget - OMISSION_MARKER.length;
  const head = Math.floor(kept * HEAD_SHARE);
  const tail = kept - head;
  return `${masked.slice(0, head)}${OMISSION_MARKER}${masked.slice(masked.length - tail)}`;
}
var mask = (text) => redact(condense(redact(text, [PEM])), REDACTIONS);
function condense(text) {
  return condenseFences(text).replace(/\n{3,}/g, "\n\n");
}
function condenseFences(text) {
  const lines = text.split("\n");
  const starts = [];
  let offset = 0;
  for (const line2 of lines) {
    starts.push(offset);
    offset += line2.length + 1;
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
    const count2 = close - line;
    out += `${text.slice(kept, open.index)}${NOTE_START}${count2} ${count2 === 1 ? "line" : "lines"} is given verbatim]`;
    kept = (starts[close] ?? 0) + (lines[close]?.length ?? 0);
    opener.lastIndex = kept;
  }
  return out + text.slice(kept);
}
function closersOf(lines, closer) {
  const runs = lines.map((line) => closer.exec(line)?.[1] ?? "");
  return {
    runs,
    longest: { "`": longestAfter(runs, "`"), "~": longestAfter(runs, "~") }
  };
}
var closes = (closer, opener) => closer.startsWith(opener.charAt(0)) && closer.length >= opener.length;
function longestAfter(runs, char) {
  const longest = new Array(runs.length + 1).fill(0);
  for (let k = runs.length - 1; k >= 0; k--) {
    const run = runs[k] ?? "";
    longest[k] = Math.max(
      longest[k + 1] ?? 0,
      run.startsWith(char) ? run.length : 0
    );
  }
  return longest;
}
function redact(text, rules) {
  return rules.reduce(
    (t, { pattern, replacement }) => t.replace(pattern, replacement),
    text
  );
}
function buildPrompt(task, context) {
  const brief = prepareBrief(task);
  const budget = Math.min(
    BUDGET_CHARS - brief.length - CONTEXT_LABEL.length,
    CONTEXT_CAP_CHARS
  );
  if (context === "" || budget < CONTEXT_MIN_CHARS) return brief;
  return `${brief}${CONTEXT_LABEL}${prepareBrief(context, budget)}`;
}
function descriptionText(description) {
  if (typeof description !== "string") return "";
  const text = mask(description).replace(/\s+/g, " ").trim();
  const cut = text.slice(0, ROLE_CAP);
  return /[\uD800-\uDBFF]$/.test(cut) && text.length > ROLE_CAP ? cut.slice(0, -1) : cut;
}
function roleText(description) {
  return descriptionText(description) || NO_DESCRIPTION;
}
function routingState(raw) {
  return {
    role: roleText(raw.role),
    description: descriptionText(raw.description),
    task: buildPrompt(raw.task, raw.context ?? "")
  };
}

// src/core/parts/tier.ts
var TIER_DOWN = 2 ** 0.25;
var TIER_UP = 2 ** -0.5;
var JUDGMENT_POWER = 1.5;
var VISIBLE_POWER = 3;
var BOOST_DIVISOR = 4;
var LOWEST_ANSWER = 0.01;
var HIGHEST_ANSWER = 0.99;
var TIER_INSTRUCTIONS = "How much judgment does completing `task` require from an agent whose role is `role`? `description` is the caller's one-line summary of the task.";
var TIER_TEXTS = [
  "Lookup or transcription: the brief names the exact files to read or string to find, or holds the exact code, config or prose to write. It gives the commands to run and the check that proves the work done. No choice is left.",
  "Bounded judgment: the brief fixes the goal, and whatever it leaves open is routine. Check work against stated requirements, fix named defects, implement from a given plan or spec, or answer a question from a few named files.",
  "Open judgment: the part the brief leaves open is hard to get right, or a wrong choice there would be easy to miss. Make a design decision that other work depends on, find a cause the symptom does not show, solve a problem with no standard method, or judge risks and flaws that are easy to miss."
];
var judgment = {
  key: "judgment",
  question: {
    type: "noul",
    instructions: "Does `task` ask the agent for its own judgment?",
    criteria: {
      true: "The agent must judge the quality of something, decide between options, name a cause or draw a conclusion.",
      false: "The agent reports what a source says or carries out instructions it was given."
    }
  }
};
var visible = {
  key: "visible",
  question: {
    type: "noul",
    instructions: "Could the caller see that the result of `task` is wrong without redoing the work?",
    criteria: {
      true: "A failed test, an error, a missing file or a quick look at a named source shows the mistake.",
      false: "The caller would have to do the work again to learn that the result is wrong."
    }
  }
};
var odds = (yes) => {
  const p = Math.min(HIGHEST_ANSWER, Math.max(LOWEST_ANSWER, yes));
  return p / (1 - p);
};
var boost = (judged, seen) => Math.max(
  1,
  odds(judged) ** JUDGMENT_POWER * odds(seen) ** -VISIBLE_POWER / BOOST_DIVISOR
);
var tier = {
  key: "tier",
  question: {
    type: "score",
    instructions: TIER_INSTRUCTIONS,
    criteria: TIER_TEXTS
  },
  pick: fromMiddle(TIER_DOWN, TIER_UP),
  yesNo: {
    questions: [judgment, visible],
    weigh: (p, yes) => {
      const judged = yes[judgment.key];
      const seen = yes[visible.key];
      if (judged === void 0 || seen === void 0) return p;
      return { ...p, 2: p[2] * boost(judged, seen) };
    }
  }
};

// src/core/parts/work.ts
var WORK_DOWN = 2 ** 0.5;
var WORK_UP = 2 ** 0.5;
var WORK_INSTRUCTIONS = "How much work does completing `task` take for an agent whose role is `role`, once the judgment is settled? Count the steps, the files and the edge cases to verify.";
var WORK_TEXTS = [
  "A short task: one or two mechanical steps in one place, nothing to diagnose, and the given command is the whole check.",
  "An ordinary task: reading or diagnosing code, a few steps or files, and a result to verify.",
  "A long or delicate task: many steps or files, hidden edge cases, or a wrong result that would look right."
];
var work = {
  key: "work",
  question: {
    type: "score",
    instructions: WORK_INSTRUCTIONS,
    criteria: WORK_TEXTS
  },
  pick: fromMiddle(WORK_DOWN, WORK_UP)
};

// src/core/scoring/reply.ts
var MODEL_CHARS_MAX = 40;
var MODEL_NAME_CHARS = "A-Za-z0-9._/:-";
var UNSAFE = new RegExp(`[^${MODEL_NAME_CHARS}]`, "g");
var cleanModel = (model) => typeof model === "string" ? model.replace(UNSAFE, "").slice(0, MODEL_CHARS_MAX) : "";

// src/core/scoring/transport/retry.ts
var RETRIES = 2;
var TIMEOUT_MS = 1e4;
var BACKOFF_INITIAL_MS = 500;
var BACKOFF_MAX_MS = 5e3;
var BACKOFF_JITTER = 0.25;
var SERVER_DELAY_MAX_MS = 6e4;
function isRetried(outcome) {
  if (!isFailure(outcome))
    return outcome.status === 408 || outcome.status === 429 || isServerError(outcome.status);
  switch (outcome.failure) {
    case "timed out":
    case "network":
      return true;
    case "aborted":
    case "status":
    case "malformed":
    case "unknown":
      return false;
  }
}
function serverDelayMs(headers) {
  const rawMs = nonEmpty(headers.get("retry-after-ms"));
  const ms = rawMs === void 0 ? Number.NaN : Number(rawMs);
  if (Number.isFinite(ms) && ms >= 0) return ms;
  const raw = nonEmpty(headers.get("retry-after"));
  if (raw === void 0) return void 0;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) {
    return seconds >= 0 ? seconds * 1e3 : void 0;
  }
  if (!raw.endsWith("GMT")) return void 0;
  const date = Date.parse(raw);
  return Number.isNaN(date) ? void 0 : Math.max(0, date - Date.now());
}
function retryDelayMs(retry, headers) {
  const server = headers === void 0 ? void 0 : serverDelayMs(headers);
  if (server !== void 0 && server <= SERVER_DELAY_MAX_MS) return server;
  const backoff = Math.min(BACKOFF_INITIAL_MS * 2 ** retry, BACKOFF_MAX_MS);
  return Math.round(backoff * (1 - Math.random() * BACKOFF_JITTER));
}

// src/core/scoring/transport/send.ts
async function exchange(fetchFn, url, request, caller, timeout, clock) {
  if (caller.aborted) return { outcome: ABORTED };
  const controller = new AbortController();
  const stopped = new Promise((_, reject) => {
    controller.signal.addEventListener("abort", () => reject(), { once: true });
  });
  const timer = clock.after(timeout, () => controller.abort());
  const cancel = () => controller.abort(caller.reason);
  caller.addEventListener("abort", cancel, { once: true });
  try {
    const reply = await Promise.race([
      fetchFn(url, {
        method: "POST",
        headers: request.headers,
        body: request.body,
        signal: controller.signal
      }),
      stopped
    ]);
    let text;
    try {
      text = await Promise.race([reply.text(), stopped]);
    } catch (error) {
      if (isSuccess(reply.status) || caller.aborted) throw error;
      return {
        outcome: { status: reply.status, text: "" },
        headers: reply.headers
      };
    }
    return { outcome: { status: reply.status, text }, headers: reply.headers };
  } catch {
    if (caller.aborted) return { outcome: ABORTED };
    return { outcome: controller.signal.aborted ? TIMED_OUT : NETWORK };
  } finally {
    timer.cancel();
    caller.removeEventListener("abort", cancel);
  }
}
function pause(ms, caller, clock) {
  if (caller.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      timer.cancel();
      caller.removeEventListener("abort", done);
      resolve();
    };
    const timer = clock.after(ms, done);
    caller.addEventListener("abort", done, { once: true });
  });
}
async function send(fetchFn, url, request, options) {
  const { signal, clock } = options;
  const timeout = options.timeout ?? TIMEOUT_MS;
  const retries = options.retries ?? RETRIES;
  for (let retry = 0; ; retry++) {
    const { outcome, headers } = await exchange(
      fetchFn,
      url,
      request,
      signal,
      timeout,
      clock
    );
    if (retry >= retries || !isRetried(outcome)) return outcome;
    await pause(retryDelayMs(retry, headers), signal, clock);
  }
}

// src/core/scoring/ask.ts
var VERSION = true ? "0.32.6" : "dev";
var USER_AGENT = `model-router/${VERSION} (+https://github.com/Akurganow/model-router)`;
async function askOnce(input, attempt) {
  const { parts, state, fetchFn, clock, signal } = input;
  const endpoint = endpointOf(attempt);
  if (!endpoint) return UNKNOWN;
  const { url, format, model, keyHeader } = endpoint;
  const body = format.body(parts, state, model);
  const received = await send(
    fetchFn,
    url,
    {
      headers: {
        [keyHeader.name]: `${keyHeader.prefix}${attempt.key}`,
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT
      },
      body
    },
    {
      signal,
      clock,
      ...attempt.timeout !== void 0 && { timeout: attempt.timeout },
      ...attempt.retries !== void 0 && { retries: attempt.retries }
    }
  );
  if (isFailure(received)) return received;
  if (!isSuccess(received.status))
    return { failure: "status", status: received.status };
  const read = format.read(parts, received.text);
  if (isFailure(read)) return read;
  return {
    answers: read.answers,
    yes: read.yes,
    model: cleanModel(read.model),
    usage: read.usage
  };
}
async function ask(input, attempt) {
  try {
    return await askOnce(input, attempt);
  } catch {
    return UNKNOWN;
  }
}

// src/core/scoring/route.ts
async function route(input) {
  const { attempts, signal } = input;
  if (attempts.length === 0) return { skipped: KEY_UNSET };
  const failed = [];
  for (const [i, attempt] of attempts.entries()) {
    const result = await ask(input, attempt);
    if (isFailure(result)) {
      failed.push({
        holder: attempt.holder,
        reason: skipText(result, abortCategory(signal))
      });
      if (!fallsBack(result)) break;
      if (i < attempts.length - 1) input.onFallback?.(attempt.holder);
      continue;
    }
    const decision = toDecision(result, attempt.holder);
    const [first] = failed;
    return first ? { ...decision, firstFailed: first } : decision;
  }
  return skip(failed);
}
function skip(failed) {
  const [first, ...rest] = failed;
  if (!first || rest.length === 0) return { skipped: first?.reason ?? FAILED };
  return { skipped: failed.map(failedAttemptText).join(", ") };
}
function toDecision({ answers, yes, model, usage }, holder) {
  const parts = {};
  for (const [part, probabilities] of answers)
    parts[part.key] = {
      level: levelOf(part, probabilities, yes),
      probabilities
    };
  return { parts, yes, holder, model, usage };
}

// src/core/decision/decide.ts
var BAD = { skipped: BAD_REPLY };
var levelOf2 = (decision, key) => {
  const part = decision.parts[key];
  return part && {
    level: part.level,
    probability: formatProbability(part.probabilities[part.level])
  };
};
function decide(decision, tierKey, workKey) {
  if ("skipped" in decision) return decision;
  const tier2 = levelOf2(decision, tierKey);
  if (!tier2) return BAD;
  const work2 = levelOf2(decision, workKey);
  if (!work2) return BAD;
  return {
    tier: tier2.level,
    work: work2.level,
    probabilities: `${tier2.probability}/${work2.probability}`,
    suffix: decisionSuffix({
      holder: decision.holder,
      model: decision.model,
      inputTokens: decision.usage?.input_tokens,
      outputTokens: decision.usage?.output_tokens,
      failed: decision.firstFailed
    })
  };
}
async function scoreWork(input) {
  const decision = await route({ ...input, parts: [tier, work] });
  return decide(decision, tier.key, work.key);
}

// src/core/decision/ladder.ts
var EFFORT_BY_TIER = {
  0: ["medium", "high", "xhigh"],
  1: ["low", "medium", "high"],
  2: ["low", "medium", "high"]
};
var effortFor = (tier2, work2) => EFFORT_BY_TIER[tier2][work2];

// src/core/decision/outcome.ts
function outcomeOf(decided, models, kept) {
  const picked = pickModel(
    decided.tier,
    slotState(models[slotForLevel(decided.tier)])
  );
  const ladder = effortFor(decided.tier, decided.work);
  return {
    slot: picked.slot,
    model: picked.model,
    effort: kept === void 0 ? ladder : void 0,
    line: routedLine({
      level: decided.tier,
      target: picked.target,
      effort: kept ?? ladder,
      probabilities: decided.probabilities,
      suffix: decided.suffix
    })
  };
}

// src/adapters/openclaw/agents.ts
var DEFAULT_AGENT_ID = "main";
var MAX_ID_LENGTH = 64;
var VALID_ID = new RegExp(
  `^[a-z0-9][a-z0-9_-]{0,${MAX_ID_LENGTH - 1}}$`,
  "i"
);
var INVALID_CHARS = /[^a-z0-9_-]+/g;
var LEADING_DASHES = /^-+/;
var TRAILING_DASHES = /-+$/;
function normalizeAgentId(value) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  const lower = trimmed.toLowerCase();
  if (VALID_ID.test(trimmed)) return lower;
  const id = lower.replace(INVALID_CHARS, "-").replace(LEADING_DASHES, "").replace(TRAILING_DASHES, "").slice(0, MAX_ID_LENGTH);
  return id === "" ? DEFAULT_AGENT_ID : id;
}
var sameAgent = (a, b) => normalizeAgentId(a) === normalizeAgentId(b);
function findAgent(config, id) {
  const agents = config?.agents;
  if (id === void 0 || !isRecord(agents)) return void 0;
  const wanted = normalizeAgentId(id);
  const { entries, list } = agents;
  if (entries !== void 0) {
    if (!isRecord(entries)) return void 0;
    const key = Object.keys(entries).find(
      (candidate) => isRecord(entries[candidate]) && normalizeAgentId(candidate) === wanted
    );
    return key === void 0 ? void 0 : entries[key];
  }
  if (!Array.isArray(list)) return void 0;
  return list.filter(isRecord).find(({ id: itemId }) => normalizeAgentId(itemId) === wanted);
}

// src/adapters/openclaw/gates.ts
var PASS = { outcome: "pass" };
var skip2 = (reason) => ({ outcome: "skip", reason });
var NO_MODEL_VALUE = "default";
function at(value, ...path) {
  let node = value;
  for (const key of path) {
    if (!isRecord(node) || !Object.hasOwn(node, key)) return void 0;
    node = node[key];
  }
  return node;
}
var agentField = (config, id, ...path) => at(findAgent(config, id), ...path);
var namesModel = (model) => model !== void 0 && model.toLowerCase() !== NO_MODEL_VALUE;
function passesSilently(spawn) {
  return namesModel(spawn.model) || spawn.runtime === "other" || spawn.agent.kind === "invalid" || spawn.visible || spawn.context === "fork" || spawn.mode === "session" || spawn.thread;
}
function otherAgentSkip(id, { config }) {
  if (config === void 0) return agentDiscoveryFailed(id);
  const entry = findAgent(config, id);
  if (entry === void 0) return agentUnknown(id);
  return isSet(at(entry, "model")) ? setsOwnModel(id) : void 0;
}
function subagentModelSet(input, target) {
  return isSet(agentField(input.config, target, "subagents", "model")) || isSet(at(input.config, "agents", "defaults", "subagents", "model"));
}
function effortRule(input, { scope }) {
  const { spawn, config, requester } = input;
  if (spawn.thinking !== void 0)
    return { kind: "keep", label: CALLER_EFFORT };
  const kept = scope === "core" && (isSet(at(config, "agents", "defaults", "subagents", "thinking")) || isSet(agentField(config, requester, "subagents", "thinking")));
  return kept ? { kind: "keep", label: CONFIG_EFFORT } : { kind: "set" };
}
function roleOf(input, target, blank) {
  const description = agentField(input.config, target, "description");
  return nonEmpty(description) === void 0 ? blank : roleText(description);
}
function namedAgent(input) {
  const { spawn, config, requester } = input;
  if (spawn.agent.kind === "id") return spawn.agent.id;
  if (!spawn.collect) return void 0;
  const path = ["tools", "swarm", "defaultAgentId"];
  const own = agentField(config, requester, ...path);
  return nonEmpty(own === void 0 ? at(config, ...path) : own);
}
function gateSpawn(input) {
  const { spawn, requester, chosen, config } = input;
  const { task } = spawn;
  if (task === void 0 || passesSilently(spawn)) return PASS;
  const named = namedAgent(input);
  const isRequesterSpawn = named === void 0 || requester !== void 0 && sameAgent(named, requester);
  const target = isRequesterSpawn ? requester : named;
  if ("skipped" in chosen) return skip2(chosen.skipped);
  if (!input.hasKey) return skip2(KEY_UNSET);
  if (!isRequesterSpawn && chosen.scope === "core")
    return skip2(outsideCoreScope(named));
  if (subagentModelSet(input, target)) return skip2(SUBAGENT_MODEL_SET);
  if (!isRequesterSpawn) {
    const reason = otherAgentSkip(named, input);
    if (reason !== void 0) return skip2(reason);
  }
  if (config === void 0) return skip2(UNREADABLE);
  return {
    outcome: "route",
    target,
    role: roleOf(input, target, isRequesterSpawn ? FIXED_ROLE : NO_DESCRIPTION),
    effort: effortRule(input, chosen),
    chosen,
    task,
    description: spawn.description
  };
}

// src/adapters/openclaw/params.ts
var snakeCase = (key) => key.replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2").replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
function readParam(params, key) {
  if (Object.hasOwn(params, key)) return params[key];
  const snake = snakeCase(key);
  return Object.hasOwn(params, snake) ? params[snake] : void 0;
}
var readStringParam = (params, key) => nonEmpty(readParam(params, key));
var SUBAGENT_RUNTIME = "subagent";
function readAgent(params) {
  const raw = readParam(params, "agentId");
  if (typeof raw !== "string")
    return isSet(raw) ? { kind: "invalid" } : { kind: "none" };
  const id = nonEmpty(raw);
  return id === void 0 ? { kind: "none" } : { kind: "id", id };
}
function readRuntime(params) {
  const { runtime } = params;
  if (!isSet(runtime)) return void 0;
  return runtime === SUBAGENT_RUNTIME ? SUBAGENT_RUNTIME : "other";
}
function readSpawn(params) {
  const { task, taskName, visible: visible2, context, mode, thread, collect } = params;
  return {
    task: typeof task === "string" ? task : void 0,
    agent: readAgent(params),
    model: readStringParam(params, "model"),
    thinking: readStringParam(params, "thinking"),
    description: readStringParam(params, "label") ?? nonEmpty(taskName) ?? "",
    runtime: readRuntime(params),
    visible: visible2 === true,
    context: context === "fork" || context === "isolated" ? context : void 0,
    mode: mode === "run" || mode === "session" ? mode : void 0,
    thread: thread === true,
    collect: collect === true
  };
}

// src/adapters/openclaw/router.ts
var SPAWN_TOOL = "sessions_spawn";
var HOOK = "before_tool_call";
function spawnLine(api, signal) {
  let open = true;
  const onAbort = () => {
    if (!open) return;
    open = false;
    try {
      api.logger.info(LINE_PREFIX + skippedLine(abortCategory(signal)));
    } catch {
    }
  };
  if (signal.aborted) onAbort();
  else signal.addEventListener("abort", onAbort, { once: true });
  return {
    log: (message) => {
      if (!open) return;
      open = false;
      api.logger.info(LINE_PREFIX + message);
    },
    close: () => {
      open = false;
      signal.removeEventListener("abort", onAbort);
    }
  };
}
async function score({ deps, signal }, { keys }, gate) {
  return scoreWork({
    state: routingState({
      role: gate.role,
      description: gate.description,
      task: gate.task
    }),
    attempts: plan(gate.chosen, keys),
    fetchFn: deps.fetchFn,
    clock: realClock,
    signal
  });
}
async function routeSpawn(spawn) {
  const { api, deps, signal, request, requester } = spawn;
  const state = readState(api, deps.env);
  const gate = gateSpawn({
    spawn: request,
    requester,
    config: state.config,
    chosen: state.chosen,
    hasKey: Object.keys(state.keys).length > 0
  });
  if (gate.outcome === "pass") return void 0;
  const { log, close } = spawnLine(api, signal);
  try {
    return await routeGated(spawn, state, gate, log);
  } finally {
    close();
  }
}
async function routeGated(spawn, state, gate, log) {
  if (gate.outcome === "skip") return void log(skippedLine(gate.reason));
  const decided = await score(spawn, state, gate);
  if ("skipped" in decided) return void log(skippedLine(decided.skipped));
  const { model, effort, line } = outcomeOf(
    decided,
    state.settings.slots,
    gate.effort.kind === "keep" ? gate.effort.label : void 0
  );
  log(line);
  const set = {
    ...model === void 0 ? {} : { model },
    ...effort === void 0 ? {} : { thinking: effort }
  };
  return Object.keys(set).length === 0 ? void 0 : { params: set };
}
function createBeforeToolCall(api, deadlineMs, deps) {
  return async (event, ctx) => {
    try {
      if (deadlineMs < MIN_DEADLINE_MS || event?.toolName !== SPAWN_TOOL)
        return void 0;
      const requester = nonEmpty(ctx?.agentId);
      const request = readSpawn(event.params);
      return await raceDeadline(
        (signal) => routeSpawn({ api, deps, signal, request, requester }),
        deadlineMs,
        deps.clock,
        ctx?.abortSignal
      );
    } catch {
      return void 0;
    }
  };
}

// src/adapters/openclaw/index.ts
var HOOK_TIMEOUT_MAX_MS = 6e5;
var HOOK_TIMEOUT_MS = ROUTING_LIMIT_MS + HANDLER_MARGIN_MS;
var usable = (value) => typeof value === "number" && Number.isInteger(value) && value > 0 && value <= HOOK_TIMEOUT_MAX_MS;
function effectiveTimeout(config) {
  const hooks = pluginEntry(config)?.hooks;
  const perHook = isRecord(hooks?.timeouts) ? hooks.timeouts.before_tool_call : void 0;
  return [perHook, hooks?.timeoutMs].find(usable) ?? HOOK_TIMEOUT_MS;
}
function warn(api, message) {
  try {
    api.logger.warn(LINE_PREFIX + message);
  } catch {
  }
}
var TOOL_MODES = [
  "full",
  "discovery",
  "tool-discovery"
];
var COMMAND_MODES = ["full", "discovery"];
var HOOK_MODES = ["full", "discovery"];
function registerRouting(api, deps) {
  const timeout = effectiveTimeout(api.config);
  const deadline = deadlineFor(timeout);
  if (api.registrationMode === "full" && deadline < MIN_DEADLINE_MS)
    warn(
      api,
      `the hook timeout is ${timeout} ms, which leaves ${deadline} ms to route; the plugin routes nothing. Set it to ${MIN_TIMEOUT_MS} ms or more.`
    );
  api.on(HOOK, createBeforeToolCall(api, deadline, deps), {
    matcher: [SPAWN_TOOL],
    priority: 100,
    timeoutMs: HOOK_TIMEOUT_MS
  });
}
function registerBriefText(api) {
  const hooks = pluginEntry(api.config)?.hooks;
  const granted = hooks?.allowConversationAccess === true;
  const promptChangeRefused = hooks?.allowPromptModification === false || hooks?.allowPromptInjection === false;
  if (!granted || promptChangeRefused) return;
  try {
    api.on(PROMPT_HOOK, appendBriefText);
  } catch {
    warn(
      api,
      `the ${PROMPT_HOOK} hook did not register, so the brief text is off; routing is unchanged.`
    );
  }
}
function register(api, deps) {
  try {
    const mode = api.registrationMode;
    if (TOOL_MODES.includes(mode)) registerConfigTool(api, deps.env);
    if (COMMAND_MODES.includes(mode)) registerConfigCommands(api, deps.env);
    if (HOOK_MODES.includes(mode)) {
      registerRouting(api, deps);
      registerBriefText(api);
    }
  } catch {
    warn(api, "registration failed; the plugin is inert.");
  }
}
function createPlugin(deps = {
  // A lookup at each call, so a host that replaces the global fetch later is not bypassed.
  fetchFn: (url, init) => fetch(url, init),
  clock: realClock,
  env: process.env
}) {
  return { id: PLUGIN_ID, register: (api) => register(api, deps) };
}
var index_default = createPlugin();
export {
  createPlugin,
  index_default as default
};
