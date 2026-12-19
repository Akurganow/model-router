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

// src/utils/guards.ts
var isRecord = (v) => typeof v === "object" && v !== null;

// src/core/decision/slots.ts
var SLOTS = ["small", "middle", "large"];
var slotSetting = (slot) => `${slot}_model`;
var SLOT_SETTINGS = SLOTS.map(slotSetting);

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

// src/core/parts/part.ts
var LEVELS = [0, 1, 2];
var yesNoQuestions = (parts) => parts.flatMap((part) => part.yesNo?.questions ?? []);

// src/core/scoring/failure.ts
var MALFORMED = { failure: "malformed" };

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

// src/core/options/scope.ts
var SCOPE_VALUES = ["core", "extended"];
var DEFAULT_SCOPE = SCOPE_VALUES[0];

// src/core/options/settings.ts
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
var PAGE_MAX = 4;
var PAGE_VALUES = PAGE_MAX - 1;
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

// src/adapters/openclaw/setup.ts
function migrateConfig(config) {
  const entry = pluginEntry(config);
  const settings = entry?.config;
  if (entry === void 0 || !isRecord(settings))
    return { config, changes: [] };
  const { stored, changes } = migrate(settings);
  if (changes.length === 0) return { config, changes: [] };
  const plugins = config.plugins ?? {};
  return {
    config: {
      ...config,
      plugins: {
        ...plugins,
        entries: {
          ...plugins.entries,
          [PLUGIN_ID]: { ...entry, config: { ...stored } }
        }
      }
    },
    changes: [...changes]
  };
}
var setup_default = {
  id: PLUGIN_ID,
  register: (api) => api.registerConfigMigration(migrateConfig)
};
export {
  setup_default as default,
  migrateConfig
};
