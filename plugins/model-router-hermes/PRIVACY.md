# Privacy policy

model-router for Hermes Agent is a plugin published by Akurganow. This policy
says what the plugin sends, where it goes, and what the plugin keeps. Effective
2026-12-22.

## Where requests go

The plugin asks a model to score each `delegate_task` task it routes.
It never scores the main turn. The model answers on one or two paths:

- the direct path: the provider's own API, with the provider's key
- the gateway path: OpenRouter, with your OpenRouter key.

Two more paths take no second attempt on another host. Each asks a US-only
host, and a retry goes to the same host.
[The US-only hosts](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-us-only-hosts)
says what each host promises:

- the provider's US path: the provider's own US-only host, with the provider's
  key
- OpenRouter's US path: OpenRouter's US-only host, with your OpenRouter key.

The `provider` setting says whose model scores: `typesafe`, `openai`, `google` or
`perplexity`. OpenRouter is a gateway that passes the request to that
provider's model. These companies can receive the task text:

| Company | Host | It receives the text when | Key it takes |
| :-- | :-- | :-- | :-- |
| TypeSafe | `api.typesafe.ai` | `provider` is `typesafe` and `gateway` allows the direct path | the TypeSafe key, as a bearer token |
| TypeSafe | `api.us.typesafe.ai` | `provider` is `typesafe` and `gateway` is `direct-us` | the TypeSafe key, as a bearer token |
| OpenAI | `api.openai.com` | `provider` is `openai` and `gateway` allows the direct path | the OpenAI key, as a bearer token |
| OpenAI | `us.api.openai.com` | `provider` is `openai` and `gateway` is `direct-us` | the OpenAI key, as a bearer token |
| Google | `generativelanguage.googleapis.com` | `provider` is `google` and `gateway` allows the direct path | the Google key, in the `x-goog-api-key` header |
| Perplexity | `api.perplexity.ai` | `provider` is `perplexity` and `gateway` allows the direct path | the Perplexity key, as a bearer token |
| OpenRouter | `openrouter.ai` | `gateway` allows its path, as the gateway to each provider | the OpenRouter key, as a bearer token |
| OpenRouter | `us.openrouter.ai` | `gateway` is `openrouter-us` | the OpenRouter key, as a bearer token |

The `gateway` setting decides which paths are open:

| `gateway` | First request | Second request, after a failure |
| :-- | :-- | :-- |
| `direct`, the default | the provider, with its key | none |
| `auto` | the provider, with its key | OpenRouter, with the OpenRouter key |
| `openrouter-first` | OpenRouter, with the OpenRouter key | the provider, with its key |
| `openrouter` | OpenRouter, with the OpenRouter key | none |
| `direct-us` | the provider's US-only host, with its key | none |
| `openrouter-us` | OpenRouter's US-only host, with the OpenRouter key | none |

`direct-us` works with `typesafe` and `openai` only. With `google` or
`perplexity` the plugin sends nothing, as
[A provider with no US-only host](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#a-provider-with-no-us-only-host)
says.

A path with no key is left out. With both keys under `auto` or `openrouter-first`, one task may reach both the provider and OpenRouter.
A setting that is not valid sends nothing, as
[A setting that is not valid](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#a-setting-that-is-not-valid)
says.

A model setting does not decide whether a request leaves: with a key set and
no model set, each routed task is still sent for scoring, as
[A slot with no model](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#a-slot-with-no-model) says.

[The provider and the gateway](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-provider-and-the-gateway)
gives the fallback rules.

Each key goes only to the host above of the company it is stored for, whoever
issued it, as
[Keys](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#keys)
explains.

Hermes's env file or environment can supply a key, as [What the plugin
stores](#what-the-plugin-stores) says.

## What the plugin sends

Each routed task sends an HTTPS POST to the company the table above names. The
JSON body holds:

- the task's `goal` text, prepared as
  [The task text](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-task-text)
  says
- the task's `context` text, when the task has one. It follows the goal, at
  most 3,000 characters, prepared the same way. Goal and context together stay
  within 12,000 characters, and the context is left out when less than 500
  characters of room remain
- the role text, the request's `role` field: one fixed text that ships with
  the plugin. Hermes passes this backend the goal, the context, the task's
  index and the parameters the plugin declares, so the plugin has no agent
  description to send.
  [model-choice.md](https://github.com/Akurganow/model-router/blob/main/plugins/model-router/docs/model-choice.md#the-fixed-role-text)
  says why the text is fixed
- the task's `description` parameter, when the delegating model sets one, or
  an empty description. The plugin condenses and masks it like the task text,
  turns each run of whitespace into one space, and cuts it to 500 characters.
  A private name in a description still leaves your machine, as
  [Descriptions and private names](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#descriptions-and-private-names)
  says
- the model of the endpoint and the scoring questions, as
  [The request](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-request)
  lists them

[The request](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-request)
lists the headers the plugin sets. The goal and the context
hold whatever the model put in them, which can include code. Hermes routes all
tasks of a call, one after another, before any child starts, and the plugin
sends each request during that routing. A task that Hermes later refuses was
already sent. A task that sets the `level` parameter is not scored and sends
no request. That list is the whole request, and
[the plugin sends no telemetry](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#no-telemetry).

## The program the plugin starts

The plugin starts one Node program, `route.mjs`, for each task it scores. It also
starts it once for each task that sets a `level` and for each call of the config
tool, to check the stored `models` value. That run gets only this value, gets no
key and makes no request. The plugin uses Hermes's own Node and never the Node
on `PATH`. The program makes the requests above.

- The plugin hands the program the task text, the context, the description, its
  settings and the keys on standard input. A key never appears in the program's
  environment or arguments.
- The program's environment holds only `PATH`, `HOME`, `TMPDIR`,
  `SYSTEMROOT`, the proxy variables `HTTPS_PROXY`, `HTTP_PROXY` and `NO_PROXY`
  in both cases, `NODE_EXTRA_CA_CERTS`, `SSL_CERT_FILE` and
  `NODE_USE_ENV_PROXY`. With `HTTPS_PROXY` or `HTTP_PROXY` present, the plugin
  turns Node's proxy support on, as [Node](README.md#node) details.
- The program answers with one line of JSON on standard output. The plugin
  discards its standard error.
- The program ends after one answer.

## Requests and billing

One task sends at most four requests, as
[Retries and the second attempt](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#retries-and-the-second-attempt)
explains.

One routing limit covers all tasks of a `delegate_task` call, both attempts and
all retries included.
[Sequential routing and the shared budget](README.md#sequential-routing-and-the-shared-budget)
gives the limit. A task that starts after the limit has passed sends nothing, so
a call can send fewer requests than it has tasks.
[The routing limit and billing](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-routing-limit-and-billing)
says what a request in flight can cost. The plugin sends no other request.

## What each company does with the text

The companies' own pages are linked at
[What each company does with the text](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#what-each-company-does-with-the-text).

## What the plugin stores

The plugin keeps no file of its own. In memory it holds the routing-budget
record, which has the start and end times of the current call, and the last 128
distinct routing lines. Both leave when the gateway or the plugin host stops.

It reads a key only for a company that the `provider` and `gateway` settings
allow. It reads the key through Hermes's own secret reader, from the variable
`TYPESAFE_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `PERPLEXITY_API_KEY` or
`OPENROUTER_API_KEY`. It does not read `GOOGLE_API_KEY`. [Keys](README.md#keys) says where Hermes
holds them. The plugin holds a key in memory only while it routes a task or
reports its settings. To score a task, it passes the key to the program above on
standard input.

A key in Hermes's env file is a variable in the environment of the gateway
and of the plugin host. Like any key in the environment, it is
visible to the programs Hermes starts. Keep a key out of the environment of
programs you do not trust.

At each task the plugin reads its own settings through Hermes: `provider`,
`gateway`, `models`, `small_model`, `middle_model` and `large_model`. It reads the task's
`description`, `reasoning_effort` and `level` parameters. It also reads the
`delegation` section of Hermes's configuration, which Hermes passes with the
task. It uses `model`, `provider`, `base_url`, `api_key` and `profile` to decide
whether to route, and `reasoning_effort` to decide whose effort stays. The plugin
reads `api_key` only to see whether it is set. The value never enters a request,
a log line or the program above. The plugin hands the `delegation` section
without `service_tier`, `instructions` and `toolsets` back to Hermes as the base
of the route, as Hermes's own default backend does, with a model, a provider and
an effort changed when it routes.
When the section sets no effort, every route carries the task's
`reasoning_effort` parameter.

The plugin reads no credential of a model's provider except the keys above.
Hermes's own OpenRouter, OpenAI and Gemini providers and its Perplexity web
search read the same keys, and a key you save for the plugin may serve your own
Hermes session too. [Keys](README.md#keys) says how, and how to keep another
provider. The plugin sets the model and provider you named in a slot on the task. Of the
settings, the task parameters and the `delegation` section, only the description
and the scoring model that `models` names for the provider leave your machine, in
the request, as described above.

The `model_router_config` tool only reads.
[The config tool](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-config-tool)
says what it reports.

The commands `/model-router-provider` and `/model-router-gateway` write the
plugin's `provider` and `gateway` settings into Hermes's configuration. They
write only from a local session, which is a Hermes CLI, TUI or Desktop session. The plugin writes no other setting, no
file, and never `delegation.backend`. You assign `small_model`,
`middle_model` and `large_model` yourself, in Hermes's configuration.

The plugin writes one line per routed or skipped task. It puts the line in the
task's `route.label`, which Hermes shows with the child's progress and result,
and in Hermes's `agent.log` at INFO level, once per distinct line.
[The label and the log](README.md#the-label-and-the-log) lists its fields. It
holds no task text, no context and no key.

## Fails open

The plugin fails open, as
[Fails open](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#fails-open)
defines it. It never refuses a task. When it fails open, it returns the route
Hermes's default backend would give the task.

The plugin cannot promise more than that:

- The child can still fail on the model.
- A model set on a task loses Hermes's configured fallbacks, unless
  `delegation.fallback_providers` declares them.
- Hermes fails delegation closed when `delegation.backend` names a backend that
  no enabled plugin provides. If you disable or remove the plugin and leave
  `delegation.backend` at `model-router`, every `delegate_task` call returns an
  error. [The steps to turn it off](README.md#turn-it-off) give
  the order.

## Your choices

Every plugin offers the choices in
[Your choices](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#your-choices).
Here, remove the keys from Hermes's env file and from the environment. Set
`delegation.backend` back to `default`, and nothing is sent.
[Turn it off](README.md#turn-it-off) says how.

## Children

The plugin is a developer tool and is not intended for people under 18.

## Changes and contact

Changes to this policy appear in this repository's history. Questions go to
https://github.com/Akurganow/model-router/issues.
