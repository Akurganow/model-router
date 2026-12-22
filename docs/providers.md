# How the plugins use the providers

This page holds what the four plugins do the same way when they ask a scoring model about a task.
Each plugin's privacy policy and README keep what is specific to the plugin, and link here for the rest.
The word task stands for one routed unit of work.
It is an Agent tool call in Claude Code, a batch item in Oh My Pi, a `sessions_spawn` call in OpenClaw and a `delegate_task` task in Hermes Agent.
The word harness stands for Claude Code, Oh My Pi, OpenClaw or Hermes Agent.
The word provider stands for the company whose model scores a task.
The word gateway stands for OpenRouter, which passes a request on to the provider and is never a provider itself.
A path is one way to the provider: the direct path is the provider's own API, and the gateway path goes through OpenRouter.
Two more paths ask a host that processes requests only in the United States: the provider's US path is the provider's own US-only host, and OpenRouter's US path is OpenRouter's US-only host.

## The provider and the gateway

The `provider` and `gateway` settings decide who receives a task.

The `provider` setting says whose model scores.
It takes the values below, and `typesafe` is the default:

| `provider` | The model that scores |
| :-- | :-- |
| `typesafe`, the default | Jev from TypeSafe, the model the plugin's questions are fitted to |
| `openai` | OpenAI's model; costs more than Jev and its answers are not fitted |
| `google` | Google's model; costs more than Jev and its answers are not fitted; on a free-tier key Google may use the text |
| `perplexity` | Perplexity's model; costs less than Jev, and nothing through OpenRouter's `:free` variant; its answers are not fitted |

The `gateway` setting says how OpenRouter is used to reach the provider:

| `gateway` | First path | Second path, after a failure |
| :-- | :-- | :-- |
| `direct`, the default | the provider's own API | none |
| `auto` | the provider's own API | OpenRouter |
| `openrouter-first` | OpenRouter | the provider's own API |
| `openrouter` | OpenRouter | none |
| `direct-us` | the provider's US-only host | none |
| `openrouter-us` | OpenRouter's US-only host | none |

[The US-only hosts](#the-us-only-hosts) says what the last two values promise and what each needs.
The direct path and the provider's US path take the key of the provider you chose, and the gateway path and OpenRouter's US path take the OpenRouter key.
A path whose key is not set is left out, so with one key set the plugin uses that key's path alone.
With both keys set, the second path gets the task only when the first fails.
The failures that count are a `network error`, a timeout of the request (it prints `timeout`), and HTTP status 401, 402, 403, 404, 408, 429 or 5xx.
The second path never gets it after 400, 422, `cancelled`, the routing limit (which also prints `timeout`), a bad reply or `failed`.
An error status counts as that status even when its body cannot be read, unless the routing limit or a cancel ends the request first.
A 2xx reply whose body cannot be read is a `network error`, or a `timeout` when the body does not end in time.

A bad key gets HTTP 401 from OpenAI and OpenRouter, and HTTP 400 from Google's own API.
400 is no fallback status, so under `auto` a bad Google key skips the task with `HTTP 400`.

Under `perplexity`, the OpenRouter path asks the `:free` variant of the scoring model by default.
OpenRouter rate limits every `:free` variant.
A 429 from that limit counts as a failure, so under `auto` or `openrouter-first` the task reaches the second path.
[OpenRouter's limits page](https://openrouter.ai/docs/api-reference/limits) holds the figures.

## The US-only hosts

Under `direct-us` and `openrouter-us` the task text goes to a host that its company documents as US-only.
[The address table](#the-request) lists the address of each.
Each company's own page sets what the host promises and who may use it:

- TypeSafe: its US endpoint, `api.us.typesafe.ai`, processes requests only in the United States, and TypeSafe charges more for it.
  Its ordinary host, `api.typesafe.ai`, picks the processing region itself, by your location and its load.
  Its page is [Regional endpoints](https://docs.typesafe.ai/api/regional-endpoints).
- OpenAI: `us.api.openai.com` serves only an organization that OpenAI made eligible for data residency and that turned it on.
  The page lists the Decisions API with regional processing in the United States, and it says that availability in a region does not imply that inference is performed there.
  OpenAI charges more on this host for some models.
  Its page is [Data residency](https://developers.openai.com/api/docs/guides/data-residency).
- Google's Gemini API and Perplexity document no US-only host.
  So `direct-us` works with `typesafe` and `openai` only, and [a provider with no US-only host](#a-provider-with-no-us-only-host) says what the plugin does for the other two.
- OpenRouter: a request to `us.openrouter.ai` goes only to shared provider endpoints in the United States, and when none can serve it, OpenRouter answers with an error instead of sending it out of the region.
  A request that a provider key of your own serves, which OpenRouter calls BYOK, goes to the region of your own deployment instead.
  The host serves only an account on a Business or Enterprise plan, and only the models of [its US list](https://us.openrouter.ai/api/v1/models).
  Its page is [In-Region Routing](https://openrouter.ai/docs/guides/features/in-region-routing).

Neither value has a second attempt.
A second attempt on another host would break the promise the value makes.

The plugin sets no redirect rule of its own, so the harness's fetch decides what a redirect does.
In Oh My Pi, in OpenClaw and in the Node step of Hermes Agent the plugin calls the runtime's global `fetch`, which follows a redirect by default.
After a 307 or 308 answer [the Fetch standard](https://fetch.spec.whatwg.org/#http-redirect-fetch) repeats the POST with its body, so there a host that answers with one sends the task text on to the address it names.
In Claude Code, `$.http.fetch` follows up to five redirects, as [the mod API page](https://code.claude.com/docs/en/plugins/mods/api) says; whether it sends the body again is not established.
No host in the address table was seen to answer with a redirect.

The plugin checks neither the OpenRouter plan nor the US list before it sends a request, because both change with no release of the plugin.
A refusal reaches you as the skipped line of a failed request, such as `skipped, HTTP 403`, and [A failed attempt](#a-failed-attempt) names the likely causes.

## A setting that is not valid

Each of `provider`, `gateway` and `scope` takes only the values of its own list.
A stored setting that holds any other text is not valid, a value with a space around it included.
An absent value, a value that is not text and a blank text read as the default.
Hermes Agent has no `scope` setting.
The `models` setting has no list.
[The `models` setting](#the-models-setting) says when its value is not valid.

While a setting is not valid, the plugin routes no task.
Each task runs as it would without the plugin.
The plugin reads no key and sends no request.
The skipped line gives the reason `<setting> not valid: run setup`, for example `provider not valid: run setup`.
Where more than one setting is not valid, the reason names the first of `provider`, `gateway`, `scope` and `models`.
In Oh My Pi two gates stand before this check, as [Gate reasons](../plugins/model-router-omp/README.md#gate-reasons) lists.
In Hermes Agent a task with no level meets the `models` check in its Node step, after [the gates in Hermes Agent](../plugins/model-router-hermes/README.md#the-gates). By then the plugin has read its keys.

The skipped line shows for these tasks:

- In Oh My Pi, the tasks the stored `scope` covers.
  When `scope` itself is not valid, they are the tasks of the default scope.
- In OpenClaw, every spawn that does not pass through unchanged.
- In Hermes Agent, every task.

Claude Code hands the plugin an option's default in place of any stored `provider`, `gateway` or `scope` value that the option's list does not hold.
So in Claude Code the plugin routes by the default, and no setup line shows.
`models` is a free string with no list, so Claude Code hands it on as stored and the setup line shows.
[A stored value outside an option's list](../plugins/model-router/README.md#a-stored-value-outside-an-options-list) says what that changes after an update.

Code migrates stored settings through [the migration ladder](#the-migration-ladder).
A value that no step can read still skips with the setup line.
To set a valid value, run the `model-router-setup` skill of your plugin, or give the setting's command a value.

### A provider with no US-only host

`google` and `perplexity` have no endpoint on the provider's US path, because [neither company documents a US-only host](#the-us-only-hosts).
With `gateway` set to `direct-us` and `provider` set to one of them, both values are valid and the plugin still routes no task.
The skipped line gives the reason `no US-only address for <provider>: run setup`, for example `no US-only address for google: run setup`.
The plugin reads no key and sends no request.
The reason shows after a `provider` or `gateway` that is not valid, and before `scope` and `models`.

In Oh My Pi, OpenClaw and Hermes Agent the line shows for the tasks listed above for a setting that is not valid.
Claude Code shows this line too, for the tasks that show its `models` line, because both values are in their lists and reach the plugin.
To route again, set `provider` to `typesafe` or `openai`, or set `gateway` to another value.

### Retired values of `provider`

Earlier versions took `auto`, `openrouter-first` and `openrouter` as values of `provider`.
They are values of `gateway` now, so a stored `provider` that holds one is not valid.
One pair of settings gives the same requests as before:

| Stored `provider` | Set `provider` to | Set `gateway` to |
| :-- | :-- | :-- |
| `auto` | `typesafe` | `auto` |
| `openrouter-first` | `typesafe` | `openrouter-first` |
| `openrouter` | `typesafe` | `openrouter` |

The setup skill proposes the pair, and nothing is set before you agree.
Set `gateway` first and `provider` second.
While `provider` is not valid nothing is routed, so no task takes a path you did not choose.
A stored `typesafe` needs no change.
In Claude Code a retired value reaches the plugin as the default.

## The `models` setting

Every harness has a `models` setting that names the scoring model of each provider.
It takes one of these forms:

- The short form, such as `typesafe:jev-latest, openai:gpt-6-luna`.
  Braces around it are optional, but [leave them out in Hermes Agent](../plugins/model-router-hermes/README.md#the-scoring-model-of-each-provider).
  Commas split the entries, and each entry splits at its first colon.
  Spaces around a part and one trailing comma are allowed.
  A model name that holds a comma, a quote or a brace needs the JSON form.
- A JSON object, such as `{"typesafe": "jev-latest", "openai": "gpt-6-luna"}`.
- A native object, in OpenClaw and Hermes Agent.

A provider with no entry uses its default model for the path, as the table of [The request](#the-request) lists.
A blank value, an absent value and `{}` mean every default.

A value is not valid for any of these:

- a provider that is not a value of `provider`;
- an empty model;
- an entry with no colon;
- a provider named twice;
- a model with a slash;
- a JSON value that is not a string;
- a text that is neither form.

While `models` is not valid, the plugin routes no task.
The skipped line reads `models not valid: run setup`, unless an earlier gate skips the task first, as [the Hermes Agent order](#a-setting-that-is-not-valid) says.
The config tool names the failing entry.
A slash is never valid, so `models` never sends the task text to a company other than the one `provider` names.

### The model name on each path

The stored name goes as written to the provider's own API, on the direct path and on the provider's US path.
The module of each provider holds its OpenRouter names, and OpenRouter's US path takes the same name as the gateway path.
The config tool prints each provider's OpenRouter model on its `<provider> model` line, as [The report lines](#the-report-lines) shows.
`jev-preview` has no OpenRouter model.

A name that the module does not map goes bare on TypeSafe's System One route, and as `<vendor>/<name>` on the Decisions route of every other provider.
OpenRouter answers an unknown name with HTTP 400, which gets no second attempt, as [the fallback rule](#the-provider-and-the-gateway) says.
So under `openrouter-first`, routing skips with `HTTP 400` and never asks the provider's own API.

### The report lines

The config tool prints these lines after the setting lines:

- `models: <stored text>`, or `models: unset` when nothing is stored.
- ` (not valid: <entry>)` follows the text when `models` is not valid, and no provider lines print.
- Then one line for each provider: `<provider> model: <direct name> (OpenRouter: <slug>)`.

With one entry stored and a TypeSafe key set, the tool prints:

```text
provider: typesafe
gateway: direct (typesafe)
scope: core
models: openai:gpt-6-luna
typesafe model: jev-1.16.0 (OpenRouter: typesafe/jev-1.16)
openai model: gpt-6-luna (OpenRouter: openai/gpt-6-luna-decisions)
google model: gemini-decision-1 (OpenRouter: google/gemini-decision-1)
perplexity model: pplx-decider-latest (OpenRouter: perplexity/pplx-decider-v1.3:free)
typesafe key: set
```

### The migration ladder

A ladder of steps in the core migrates stored settings on every read, in every harness.
Each step recognises its input from the data, changes nothing on a second run, and stores no version.
Today the ladder holds no step.

The plugin writes no setting when it loads.
Where the harness lets the plugin migrate its own config, the plugin README says so.
The setup skill cleans up stored fields: it compares their names with the declared ones and acts on the person's word.

## Keys

Each provider has its own key, and OpenRouter has one for the gateway to all of them.
A US-only host takes the key of its company's ordinary host, so the two US paths add no key.
The plugin reads these keys, each from one variable:

| Key holder | Variable | Get a key from |
| :-- | :-- | :-- |
| `typesafe` | `TYPESAFE_API_KEY` | [TypeSafe](https://console.typesafe.ai/keys) |
| `openai` | `OPENAI_API_KEY` | [OpenAI](https://platform.openai.com/api-keys) |
| `google` | `GEMINI_API_KEY` | [Google](https://aistudio.google.com/docs/api-key) |
| `perplexity` | `PERPLEXITY_API_KEY` | [Perplexity](https://console.perplexity.ai) |
| `openrouter` | `OPENROUTER_API_KEY` | [OpenRouter](https://openrouter.ai/settings/keys) |

The plugin does not read `GOOGLE_API_KEY`.
A key counts as set when a place the plugin reads for it holds non-blank text.
Each plugin README names where else a key can sit and, in a harness that has one, the setting that holds it.
A plugin reads a key only for a holder that the `provider` and `gateway` settings allow.
Each key goes only to a host of the company it is stored for, whoever issued it, at an address that [The request](#the-request) lists, so no environment variable moves a key to another host.
An environment variable can supply a key, and with it the account that receives the task text.
Each key identifies your account to the company that issued it.
With no key for any allowed path, each task the plugin would score reports `key unset`.
A key with no model still scores: [A slot with no model](#a-slot-with-no-model) says what the plugin does then.

## The config tool

The config tool prints one line for each setting, then one line for each key:

- The provider line reads `provider: <value>`, with a value from [the `provider` table](#the-provider-and-the-gateway).
- The gateway line holds the value and, in order, who the plugin asks, as in `gateway: auto (typesafe, then openrouter)`.
  The name is the provider's own on the direct path and on the provider's US path, and `openrouter` on the gateway path and on OpenRouter's US path.
- The scope line reads `scope: core`, in a harness that has the setting.
- A key line reads `<holder> key: set` or `<holder> key: unset`, with a holder from [Keys](#keys).
  The tool prints one for each path the `gateway` value allows, in the same order.

With the defaults and a TypeSafe key set, the tool prints:

```text
provider: typesafe
gateway: direct (typesafe)
scope: core
typesafe key: set
```

With `provider` set to `openai`, `gateway` set to `auto`, and an OpenAI key set and no OpenRouter key, it prints:

```text
provider: openai
gateway: auto (openai, then openrouter)
scope: core
openai key: set
openrouter key: unset
```

The tool never returns a key, its length or any part of it.
When a harness cannot read its settings, Oh My Pi prints `settings unreadable`, and OpenClaw and Hermes Agent print `error: <message>`.
In OpenClaw and Hermes Agent the tool also prints each slot setting between the setting lines and the key lines, as its README says: the configured value, or `unset`.
[The `models` setting](#the-models-setting) lists the `models` lines, which follow the setting lines in every harness.

[A setting that is not valid](#a-setting-that-is-not-valid) prints its stored text and the values to use, as `<setting>: <stored text> (not valid: use one of <values>)`.
A valid setting prints as `<setting>: <value>`.
In this case the gateway line names nobody, and the tool prints no key line:

```text
provider: typesafe
gateway: fast (not valid: use one of direct, auto, openrouter-first, openrouter, direct-us, openrouter-us)
scope: core
```

For [the pair that routes nothing](#a-provider-with-no-us-only-host), `direct-us` with `google` or `perplexity`, the provider line and the gateway line each carry the reason, and the tool prints no key line:

```text
provider: google (no US-only address for google: run setup)
gateway: direct-us (no US-only address for google: run setup)
scope: core
```

In Claude Code no value setting prints as not valid, because [the plugin never gets such a value](../plugins/model-router/README.md#a-stored-value-outside-an-options-list).
The two lines of a provider with no US-only host print in Claude Code too.
`models` can print as not valid in every harness, as [The `models` setting](#the-models-setting) says.

## A slot with no model

This section holds for Oh My Pi, OpenClaw and Hermes Agent.
Each of them takes the model for a level from a slot:

| Level | Judgment the task needs | Slot | Setting in OpenClaw and Hermes Agent |
| :-- | :-- | :-- | :-- |
| 0 | Lookup or transcription | `small` | `small_model` |
| 1 | Bounded judgment | `middle` | `middle_model` |
| 2 | Open judgment | `large` | `large_model` |

In Oh My Pi each slot is a model role, as [Models in the Oh My Pi guide](../plugins/model-router-omp/README.md#models) lists.

In OpenClaw and Hermes Agent a slot is set when its setting names a model.
In Oh My Pi a slot is set when omp has a model for the slot's role.
Otherwise the slot is unset.
For an unset slot, the task keeps the model the harness gives it.
For a task it scores, the plugin still sets the effort, with the exceptions that each guide lists.
Those lists are [Efforts the plugin keeps in Oh My Pi](../plugins/model-router-omp/README.md#efforts-the-plugin-keeps), [Efforts the plugin keeps in OpenClaw](../plugins/model-router-openclaw/README.md#efforts-the-plugin-keeps) and [Precedence in Hermes Agent](../plugins/model-router-hermes/README.md#precedence).
The routing line names the slot and its state in place of a model, as in `L1 middle model unset`.

An unset slot is your choice and needs no fix: its level runs on the harness's model.
The plugin sets the model you named and does not check that it runs.
No task skips because a slot has no model, so with a key set the plugin still sends each task it scores to the provider and sets its effort.

## The request

The request is an HTTPS POST.
Its JSON body names the model of its endpoint and holds the scoring questions with their descriptions, which ship with the plugin.
The score questions carry three descriptions each, one for each level.
The question `tier` asks how much judgment the task needs.
The question `work` asks how much work the task takes.
Two yes/no questions, `judgment` and `visible`, carry two descriptions each, of a yes and of a no.
Their answers can raise the tier, as [the judgment and visible questions](../plugins/model-router/docs/model-choice.md#the-judgment-and-visible-questions) explain.
Each format sends them as its API's yes/no question: `noul` on System One, on OpenRouter's Decisions route and on Google's API, and `predicate` on OpenAI's API.
A `predicate` has no field for the two descriptions, so its instructions carry them.
Each plugin's README lists the questions it asks.

The System One format takes the routing state as an object.
Every path of TypeSafe and Perplexity's direct path use it.
The Decisions formats carry the state as JSON text.
OpenAI's and Google's own APIs and OpenRouter's Decisions route use them.

Each provider and path has its own address and model:

| `provider` | Path | Address | Model |
| :-- | :-- | :-- | :-- |
| `typesafe` | direct | `https://api.typesafe.ai/v1/systemone` | `jev-1.16.0` |
| `typesafe` | OpenRouter | `https://openrouter.ai/api/v1/systemone` | `typesafe/jev-1.16` |
| `typesafe` | the provider's US path | `https://api.us.typesafe.ai/v1/systemone` | `jev-1.16.0` |
| `typesafe` | OpenRouter's US path | `https://us.openrouter.ai/api/v1/systemone` | `typesafe/jev-1.16` |
| `openai` | direct | `https://api.openai.com/v1/decisions` | `gpt-6-luna` |
| `openai` | OpenRouter | `https://openrouter.ai/api/alpha/decisions` | `openai/gpt-6-luna-decisions` |
| `openai` | the provider's US path | `https://us.api.openai.com/v1/decisions` | `gpt-6-luna` |
| `openai` | OpenRouter's US path | `https://us.openrouter.ai/api/v1/decisions` | `openai/gpt-6-luna-decisions` |
| `google` | direct | `https://generativelanguage.googleapis.com/v1beta/decisions` | `gemini-decision-1` |
| `google` | OpenRouter | `https://openrouter.ai/api/alpha/decisions` | `google/gemini-decision-1` |
| `google` | OpenRouter's US path | `https://us.openrouter.ai/api/v1/decisions` | `google/gemini-decision-1` |
| `perplexity` | direct | `https://api.perplexity.ai/v1/decisions` | `pplx-decider-latest` |
| `perplexity` | OpenRouter | `https://openrouter.ai/api/alpha/decisions` | `perplexity/pplx-decider-v1.3:free` |
| `perplexity` | OpenRouter's US path | `https://us.openrouter.ai/api/v1/decisions` | `perplexity/pplx-decider-v1.3:free` |

Each US path asks the same model, in the same format, as the path to its company's ordinary host.

[Perplexity's Decisions API reference](https://docs.perplexity.ai/api-reference/decisions-post.md) documents its direct path.

Under `typesafe`, the direct path asks `jev-1.16.0` and the OpenRouter path asks its slug, `typesafe/jev-1.16`.
It is TypeSafe's long-term-support release: [TypeSafe's Models page](https://docs.typesafe.ai/models) guarantees it through 2028-12-16 and promises 12 months' notice before it retires.
The name is pinned, so the picks do not shift when an alias moves.
To follow an alias instead, set `models` to `typesafe:jev-latest`; the picks can then shift when a release ships.
The routing line names the model that answered.

The plugin sets exactly four request headers:

- `Authorization: Bearer <key>`, with the provider's key on the direct path and on the provider's US path, and the OpenRouter key on the gateway path and on OpenRouter's US path; Google's own API takes `x-goog-api-key: <key>` in its place
- `Accept: application/json`
- `Content-Type: application/json`
- `User-Agent: model-router/<version> (+https://github.com/Akurganow/model-router)`, where `<version>` is the plugin version.

No header names the runtime, the operating system or the architecture.

A task whose text quotes an image reference, `<image:` and 32 lowercase hexadecimal digits and `>`, goes out as text like any other text.
Every endpoint of an ordinary host in the table above accepts such a request.
The US-only hosts were not tested with one.

## No telemetry

The body and the headers above are the whole request, apart from the transport headers that the HTTP client adds, such as `host` and `content-length`.
The plugin sends no telemetry and no other data about you or your machine.

## The task text

Before the task text leaves, the plugin masks private key blocks, condenses the text, then masks the other token-shaped strings.
Condensing replaces each code block fenced with three or more backticks or tildes by a note of its line count.
A block closes at a line of at most three spaces, a run of the same character at least as long as the opening run, then only spaces or tabs.
An opening run after a list marker or an indent of four columns or more closes at any indent.
A block with no such line stays as it is.
Masking replaces these shapes with `***`:

- a private key block in PEM form, from its `BEGIN` line to its `END` line, or, with no `END` line, the header and the base64 lines after it;
- the user and password in a URL, of any length, as in `postgres://user:pass@host`, which keeps its scheme and host; the password may hold `@`, but a password with `/`, `?` or `#` is not masked;
- the credentials of an `Authorization` header: after a scheme such as `Basic`, `Bearer`, `Digest` or `Token`, up to the unescaped quote or backtick that encloses them, or to the end of the line when none does or it encloses nothing or a `${…}` with more than a name in it; with no scheme, a single value of 16 or more characters;
- a 40-character AWS secret within 100 characters after an access key id, on the same line;
- a JSON Web Token;
- GitHub, GitLab, Slack, Stripe, npm, Hugging Face and PyPI tokens, Slack webhook URLs, Google and Perplexity API keys and AWS access key ids, by their prefixes, each with the whole run of its characters;
- a `Bearer` token, in any case;
- an `sk-` key, such as an OpenAI, Anthropic or OpenRouter key;
- the `user:password` after `-u`, also attached as in `-uuser:pass` or after a group of short flags that ends in `u` as in `-fsSu`, and after `--user` or `--proxy-user`;
- the word after `password`, `passphrase` or `passwd` followed by `is` or `was`, with or without a colon;
- the value assigned with `=`, `==`, `===`, `:=`, `:` or, when the name or the value is quoted, `=>` to a name that ends in `key`, `token`, `secret`, `password` or `passphrase`, in any case, or to `pass`, `passwd` or `pwd` alone or after `_`, as in `DB_PASS`;
- the value after a flag whose name ends in `key`, `token`, `secret`, `password`, `passphrase`, `passwd`, `pass` or `pwd`, split from it by spaces or tabs, as in `--password s3cret` or `-storepass s3cret`;
- the value after `-p`, split from it by spaces or tabs, as in `docker login -u bob -p s3cret`.

A quoted value after `password is`, such a name, such a flag or `-p` is masked up to its closing quote on the same line, or to the end of that line.
Between another word and a `:` or ` =` with a blank after it, `key` or `pass` is prose, and the name rule leaves its value, as in `primary key: id`.
It still masks a quoted value, one of at least 6 characters with a letter and a digit, and any value when that word is `api`, `access`, `secret`, `private`, `auth`, `account`, `encryption`, `signing`, `master`, `license`, `root`, `admin`, `db`, `database` or `ssh`.
It also masks `Hotkey: Ctrl+S` and `-v $PWD:/app`.
The flag rule also masks `--sort-key name` and `--bypass on`.
The `-p` rule also masks `mkdir -p dir` and `ssh -p 22`.
The `-u` and `password` rules also mask `-u 1000:1000` and `password was reset`.
Where one such name or flag follows another, as in `--askpass --password s3cret`, the mask goes to the last value.
The agent's description and the task's one-line description are condensed and masked the same way.
A text over 12,000 characters keeps its start and its end.

## The brief text

Each plugin gives the agent that writes briefs its brief text, one fixed text on how to write a subagent brief:

```text
When model-router routes a subagent, it picks the model from this brief. Say what is already decided. If nothing is left to decide, say that nothing is; otherwise name what you leave to the subagent.
```

The scoring model reads from the brief how much is left to decide, and that picks the tier level.
The text asks that agent to say it.
This wording was measured on the Jev judge before the release, and [the record of the scoring-host runs](https://github.com/Akurganow/model-router/wiki/Runs-scoring-hosts) holds that measurement.
The text is the same in every harness, and only its place differs:

| Harness | Where the text sits | What you do |
| --- | --- | --- |
| Claude Code | the description of the `Agent` tool, [Claude Code: the brief text](../plugins/model-router/README.md#the-brief-text) | nothing |
| Oh My Pi | the system prompt of the main session, [Oh My Pi: the brief text](../plugins/model-router-omp/README.md#the-brief-text) | nothing |
| OpenClaw | the system context of a main session, [OpenClaw: the brief text](../plugins/model-router-openclaw/README.md#the-brief-text) | set the conversation-access grant |
| Hermes Agent | the line the plugin adds to the `delegate_task` description, [Hermes Agent: the brief text](../plugins/model-router-hermes/README.md#the-brief-text) | nothing |

## Retries and the second attempt

One task makes at most two attempts, one for each path its `gateway` value allows.

With one attempt, a routed task sends one request and up to two retries, three requests in all.
The plugin retries a connection error and an HTTP status 408, 429 or 5xx, and no other status.
The retries send the same body.
Before a retry the plugin waits as a `Retry-After` or `retry-after-ms` header says, when that is less than 10 s, the longest routing limit.
Without such a header, or with a delay of 10 s or more, it backs off for 0.5 s, then 1 s, less some jitter.
The routing limit ends any wait, and the task is then skipped with `timeout`.

With two attempts, the first gets one request and no retry.
The plugin gives up on it after 5 s.
When less of the routing limit is left than that, a first attempt that gets no answer takes all of it, and the second is never asked.
The second then gets up to three requests as above, within the rest of the routing limit.
One task therefore sends at most four requests.

## The routing limit and billing

The routing limit is at most 10 s.
It covers the scoring, both attempts and all retries included.
Each plugin README says what its limit spans.
The plugin stops waiting at the limit, but it cannot recall a request in flight.
A request can reach its host even when its answer never returns.
A retry after a network failure may be billed more than once.
A first request the plugin gave up on may still be billed, on top of the second attempt's answer.

## What each company does with the text

The `provider` and `gateway` settings pick the company that receives the text, as [the values of these settings](#the-provider-and-the-gateway) say.
A US-only host belongs to the company of its ordinary host, and [the pages on the US-only hosts](#the-us-only-hosts) set where it processes the text.
Each company processes the request to answer the scoring questions, and the plugin author has no access to those requests.
Each company's own page sets what it does with the text:

- TypeSafe: its handling of request data is set by the [TypeSafe privacy policy](https://typesafe.ai/legal/privacy-policy).
- OpenAI: it does not train its models on API data unless the customer opts in.
  It keeps abuse-monitoring logs for a limited time, and an account can ask OpenAI to approve less.
  Its page is [Data controls in the OpenAI platform](https://developers.openai.com/api/docs/guides/your-data).
- Google: on the free tier, an unpaid service, Google may use the content to improve its products, and human reviewers may read it.
  On the paid tier Google does not use it for that, and logs it for a limited time, to detect abuse and for disclosures the law requires.
  The plugin cannot tell the tier.
  A key from a project without billing is on the free tier.
  Its page is the [Gemini API terms](https://aistudio.google.com/docs/terms).
- Perplexity: its API terms forbid training on the text.
  Without a written zero-retention agreement, Perplexity may keep it for an unstated period.
  Its pages are the [Perplexity API Terms of Service](https://www.perplexity.ai/hub/legal/perplexity-api-terms-of-service) and [Privacy and security](https://docs.perplexity.ai/docs/resources/privacy-security).
  Perplexity's consumer privacy policy says it does not apply to API offerings.
- OpenRouter, the gateway for each provider: the text reaches OpenRouter, which passes it to the provider.
  OpenRouter says it stores a prompt only when you opt in, with the exceptions its page lists.
  Each provider behind it has its own data policy, and the plugin cannot see which endpoint answered.
  For TypeSafe's System One route, OpenRouter does not document retention or training.
  For the free Perplexity endpoint, OpenRouter stores no prompt unless you opt in or child-safety screening flags it, and it lists that endpoint as [zero retention](https://openrouter.ai/api/v1/endpoints/zdr).
  Its pages are the [OpenRouter privacy policy](https://openrouter.ai/privacy), [provider logging](https://openrouter.ai/docs/guides/privacy/provider-logging) and [data collection](https://openrouter.ai/docs/guides/privacy/data-collection).

## Descriptions and private names

An agent's description and a task's one-line description can hold private names, such as a client, a product or a team.
The plugin masks token-shaped strings only, so a private name in a description leaves your machine.

## The setting commands

Each of `provider`, `gateway` and `scope` has a command, and each plugin README names it.
`models` has no command: its plugin README says how the harness writes it.
A bare command prints the setting's line, as [the config tool](#the-config-tool) prints it.
A command with a valid value writes it and prints the new line.
A value equal to the stored text, compared as it is, is not written, and the command prints `<setting> unchanged: already <value>`.
So a valid value replaces a stored value that is not valid, and a default typed over nothing stored is written.
An invalid value lists the allowed ones.
A refused or failed write prints `<setting> unchanged: <reason>` and leaves the stored value as it was.
OpenClaw and Hermes Agent add the setting's current line after a refusal.
In Claude Code, a command typed at your own prompt always writes, and only the dialog of the config tool answers `already`.
A Claude Code command from any other origin prints the setting's line and writes nothing.
In Oh My Pi, a command writes your global setting, and a project value can change the reply, as [Change the settings](../plugins/model-router-omp/README.md#change-the-settings) says.

## Your choices

Set `provider` to the company you accept: it decides whose model receives each task, directly or through OpenRouter.
Set `gateway` to `direct`, `openrouter`, `direct-us` or `openrouter-us` to send each task on one path only.
Set it to `direct-us` or `openrouter-us` to ask only [a US-only host](#the-us-only-hosts); that section says what a redirect from such a host does.
Under `auto` or `openrouter-first` with both keys set, one task can reach the provider and OpenRouter.
Under `direct`, the default, each task reaches only the provider you chose.
Remove the key of every path the `gateway` setting allows, and the plugin skips routing.

## Fails open

A plugin fails open and never throws into its harness.
A missing key, a setting that is not valid, a closed gate, an error or a timeout leaves the task to run as the harness would run it without the plugin.

## The routing line

A routed line holds the chosen level as `L<level>`, then the model or role it sets, or the state of a slot with no model.
It then holds `p=` with the probability of each chosen level, one for each question the plugin asks.
Each plugin's README gives the exact shape.

The line then names who answered: the provider on the direct path and on the provider's US path, and `openrouter` on the gateway path and on OpenRouter's US path.
The model the reply names follows, and then the token counts, as in ` · typesafe jev-1.14.0 · 812/9 tok` or ` · openai gpt-6-luna · 506/0 tok`.
A reply with no model name or no token counts leaves that part out, and the name stays.
Google's reply names no model, so its line shows none, as in ` · google · 430/0 tok`.
OpenRouter's reply names the model with a date suffix, as in ` · openrouter openai/gpt-6-luna-decisions-20261006 · 488/0 tok`.

After a fallback, a routed line ends with the attempt that failed and its reason, for example ` · openrouter openai/gpt-6-luna-decisions-20261006 · 488/0 tok · openai HTTP 429`.

After both attempts fail, a skip reason names each with its own reason, in the order they were tried, for example `skipped, openai HTTP 503, openrouter timeout`.

### A failed attempt

An attempt that gives no score has one of these reasons:

- `HTTP <status>`: the company answered with that status, after any retries.
  `HTTP 401` means the company refused the key.
  [The rule for a bad key](#the-provider-and-the-gateway) says what Google's own API answers to one.
  `HTTP 429` and `HTTP 503` mean the company refused or failed, so try again later.
  `HTTP 403` under `openrouter-us` means that the account has no plan with in-region routing: OpenRouter's US-only host answers such an account with 403.
  Set `gateway` to another value, or move the account to an OpenRouter plan with in-region routing.
  `HTTP 404` under `openrouter-us` means that no endpoint in the United States serves the model, which is the case for a model outside OpenRouter's US list.
  Set `models` to a model of that list for the provider, or set `gateway` to another value.
  A refusal under `direct-us` with `openai` most likely means that the organization has no data residency.
- `network error`: the request got no answer that could be read, after any retries.
  Check the network and try again.
- `timeout`: the request got no answer in time, or the routing limit ran out.
  [Retries and the second attempt](#retries-and-the-second-attempt) gives the wait of a first attempt.
- `cancelled`: the harness cancelled the call before the attempt ended.
  Only the Claude Code and OpenClaw plugins print it.
- `bad reply`: the company answered, but the reply lacks a valid answer to one of the questions.
- `failed`: any other error.
