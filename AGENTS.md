# Rules for agents

These rules bind every coding agent that works in this repository.
`CLAUDE.md` is a symbolic link to this file, so both names give one text.

[CONTRIBUTING.md](CONTRIBUTING.md) holds the rules for every contributor.
This file adds what an agent gets wrong without being told, on any change. A
rule for one kind of file is a rule file in `.agents/rules/`, and a procedure
is a skill in `.agents/skills/`. `.claude/rules` and `.claude/skills` are
symbolic links to those folders.

## Read first

- Before a change:
  - [Repository layout](CONTRIBUTING.md#repository-layout) and
    [Build and check](CONTRIBUTING.md#build-and-check);
  - the README of each plugin it touches.
- Look up when the case comes:
  - [docs/harnesses.md](docs/harnesses.md) for a harness fact, by its headings,
    never whole.
  - [docs/design.md](docs/design.md) when the build or CI changes.
  - In CONTRIBUTING.md: [Calibration](CONTRIBUTING.md#calibration) for a tier
    or work text, [Dependencies](CONTRIBUTING.md#dependencies) for a pin,
    [Type declarations](CONTRIBUTING.md#type-declarations) for the plugin
    tests,
    [Try the OpenClaw plugin from a checkout](CONTRIBUTING.md#try-the-openclaw-plugin-from-a-checkout)
    to run OpenClaw on your edit, and
    [Publishing to npm](CONTRIBUTING.md#publishing-to-npm) for a release.
  - `.agents/rules/tests.md` for a test.
  - `.agents/rules/documents.md` for a Markdown document.
  - `.agents/rules/plugin-skills.md` for a skill that ships with a plugin.
  - The `pull-request` skill before a push, for a pull request text, before
    a pull request is called ready to merge, and after a merge.
  - The `live-run` skill for a live run.
  - The `add-provider` skill to add a provider.

## Glossary

Each word below has one meaning in this repository. A word in code font is a
value or an identifier, not the term. The last column names the readings to
avoid.

| Term | What it is | What it is not |
| --- | --- | --- |
| harness | Claude Code, omp, OpenClaw or Hermes, as the place where a plugin runs. | Not this repository's code for it. Not the tool a contributor's agent works in on this repository, even when that tool is Claude Code or omp. |
| adapter | The TypeScript in `src/adapters/<harness>/` that joins the core to one harness. | Not the harness's own source: "OpenClaw code" is OpenClaw's, never the adapter. |
| core | The code in `src/core/`, which every adapter shares. | Not the `core` value of `scope`. |
| plugin | What a user installs into one harness: the built code of its adapter and the core, with its skills and manifest and, in Hermes, the Python that Hermes loads. | Not the harness: the plugin routes and skips, and the harness runs the task. |
| task | One unit that a plugin may route: an Agent tool call, an omp batch item, a `sessions_spawn` call or a `delegate_task` task. | Not the session that such a call starts, and not the job a person gives a session. |
| main session | A session that no task started: a person or a program opened it. Its agent writes briefs. | Never routed: no plugin changes its model. |
| subagent | The agent that a harness starts for one task. | Not a session that a person or an app opens beside the main session: that is a main session too, and no plugin routes it. |
| brief | The text that the agent handing out a task writes for its subagent. | Not what one session asks of another session. |
| task text | The brief with its context, as it leaves the machine: condensed, masked and cut to a fixed length. | Not the brief as written. |
| brief text | The fixed text that a plugin gives the agent that writes briefs, on how to write one. | Not a brief, and not the text of one. |
| provider | The company whose model scores a task: `typesafe`, `openai`, `google` or `perplexity`. | Not OpenRouter. Not the company whose model a subagent runs on. |
| gateway | OpenRouter, as a way to a provider beside the provider's own API. The `gateway` setting says which paths are tried, and in which order. | Never a provider: each provider's module holds its own OpenRouter address and model names. Not the gateway process of OpenClaw or of Hermes. |
| path | One way to a provider: the direct path, which is the provider's own API, the gateway path through OpenRouter, the provider's US path or OpenRouter's US path. Each US path asks a US-only host. | Not a file path. Not a value of the `gateway` setting, though a path and a value can bear one name: a value lists the paths to try. |
| key holder | The company a key is stored for: a provider, or `openrouter`. | Not always the provider: on the gateway path and on OpenRouter's US path the key holder is `openrouter`. Not a login token: scoring takes an API key. |
| scoring model | The model that answers the plugin's questions about a task. | Not the model a subagent runs on. Not System One or Decisions: those name APIs and their wire formats. |
| role text | The text about the agent that the scoring model reads with the task: the agent's description, or a fixed text where the plugin sends none. | Never the bare name of an agent type. Not a model role. |
| tier question | The question `tier`: how much judgment a task needs. | Not a model and not a price class: its level picks a slot. |
| work question | The question `work`: how much there is to do in a task. | Not the effort: the effort ladder takes its level together with the tier level. |
| level | 0, 1 or 2: what the pick rule makes of the scoring model's answers to the tier question or to the work question. In Hermes a task may set its tier level itself. | Not a slot, a model or an effort: the tier level picks the slot, and the two levels together pick the effort. |
| slot | `small`, `middle` or `large`: where a tier level takes its model. A slot holds a fixed model in Claude Code, a model the user set in OpenClaw and Hermes, and a model role in omp. | Not a model: a task at a slot with no model runs on the model the harness gives it. Not a model role, though the slot `middle` maps to the role `midl`. |
| effort ladder | The one table in the core that gives the effort for a tier level and a work level. | Not the migration ladder, which migrates a stored setting. |
| model role | A name that omp resolves to a model. omp finds a model for some roles by itself, as for `smol` and `slow`; `midl` has one only when the user sets it under `modelRoles`. | Not a model: in omp the plugin picks a model role and never a model. Not a role text. |
| setting | A value that a user stores for a plugin, such as `provider`, `gateway`, `scope` or `models`. | Not Claude Code's `userConfig` option, which is where that harness keeps a setting. Not a harness's own configuration, such as omp's `modelRoles`. |
| scope | The setting that says which tasks a plugin routes: `core`, the default, or the wider `extended`. Each plugin README lists both sets, and what `extended` replaces. | No value routes a task whose own call names a model. Hermes has no scope. |
| default | The value a setting reads as when none is stored, or a blank or non-text one. | Not what setup recommends to a new user: a default keeps the behaviour of a user who updates. |
| parity | The same settings, defaults, wording and setup steps in every harness that allows them, as a user sees them. | Not the same mechanism: each adapter uses what its harness offers, and parity never justifies tangled code. |
| routing line | What a plugin shows for a task it routed or skipped: a routed line, or a skipped line of the form `skipped, <reason>`. omp joins the tasks of a batch into one line. | Not shown for every task: a pass-through carries none. |
| skip | A task that the plugin leaves to run as it would without the plugin, with a skipped line that gives the reason. | Not an error: a skip fails no task. Not a pass-through. |
| pass-through | A task that the plugin leaves untouched and unscored, with no routing line: in Claude Code, for example, a task that the scope does not cover. | Not a skip: it has no reason to show. |
| gate | A condition that a plugin checks before scoring. A closed gate skips the task and names the reason. | Not a check that blocks: a closed gate only skips routing. Not a guard of the user's setup: no gate tests whether a key or a model works. |
| calibration | A run of `scripts/calibrate.ts`: it sends labelled cases to TypeSafe's model Jev and compares the picks with the labels. It starts no harness. | Not a live run. |
| live run | A run that starts a real harness with a plugin. | Not a test and not a calibration. |
| eval | A live run that `scripts/evals.ts` drives. | Not a check on a pull request: its workflow runs on manual dispatch only, because each run costs model usage. |
| paid run | A run that calls a paid model. [Paid runs](CONTRIBUTING.md#paid-runs) holds its rule. | Not every run that costs money: a Jev call, such as a calibration, is exempt. |
| evidence | What backs one fact about a harness: a permalink, a documentation page or a run, kept on the harness's evidence page of the wiki. | Not text for a tracked document: `docs/harnesses.md` states the fact alone. |
| run record | The wiki entry of one run against a real harness or a scoring host. | Not the evidence of a fact about a harness, which gets its own item on the evidence page. Not text for a tracked document. |
| generated file | A file, or a marked region of one, that `scripts/build.ts` writes. `generatedFiles` in `scripts/build/copies.ts` lists them. | Not a source, so never edited by hand: a rebuild settles a conflict in one. |
| bundle | A file of code that `scripts/build.ts` builds from `src/` for one plugin, a generated file. | Not duplication: one change of `src/` shows in a diff once for each bundle. |
| release | One version of every plugin, which the release workflow cuts on `main` when a `fix`, `feat` or breaking commit follows the last tag. | Not one part of a larger change, and not a merge into an `integration/` branch, which releases nothing. |

## What the plugins do and never do

- They route subagents only. They never change the model of the main session.
- They never override a model or an effort the user set for a task or for
  all subagents, with two exceptions that each plugin README lists. Under the
  `extended` scope the routed effort replaces one set for all subagents or in
  an agent's definition or config entry, and in Claude Code the routed model
  replaces the definition's model too. In Claude Code the routed model outranks
  `CLAUDE_CODE_SUBAGENT_MODEL`.
- They track no spend and no cost budget.
- They set the model the user chose for a slot and never check that it can
  run: the harness reports a failure. Asking the harness whether a slot is
  set is not such a check.
- They migrate a stored setting by code only through
  [the migration ladder](docs/providers.md#the-migration-ladder). A value that no step
  can read skips routing with
  [the setup line](docs/providers.md#a-setting-that-is-not-valid), except in
  Claude Code, which
  [hands the plugin the default](plugins/model-router/README.md#a-stored-value-outside-an-options-list)
  in its place.
- They hold no code for a job that a text instruction to an agent can do. A step in a skill replaces a tool that lists or sets what the harness owns.
- The routing code is TypeScript in `src/`: the questions, the pick rule,
  the effort ladder, the slot choice and the routing line. The Python of the
  Hermes plugin reads Hermes's state, runs the gates that need it, and
  applies the answer, or the model of the tier level the task sets. Add nothing
  else to it.
- The effort ladder is one table in the core.
  [model-choice.md](plugins/model-router/docs/model-choice.md) explains it.
  Add no effort rule for one harness alone.
- No code of the core branches on the name of a harness, a provider or a
  model. A difference that one of them forces is data, stated once with its
  fact.

## Four harnesses, one behaviour

- The Claude Code, omp, OpenClaw and Hermes plugins keep parity: they behave
  the same wherever the harness allows, in settings, defaults, wording and
  setup steps.
- When you plan or make a change to one adapter, look at the other three.
  Change them in the same pull request, or say in its text why one differs.
  A test or a live run of the change covers each harness it touches.
- Shared logic lives once.
  [Repository layout](CONTRIBUTING.md#repository-layout) says where.
- A claim about a harness needs a source: a permalink at a pinned commit, a
  documentation page, or the harness version and date of a run.
  `.agents/rules/documents.md` says where the fact and its evidence go.

## A rule about the source goes to Biome first

- A rule about what the source text may hold is a lint rule, not a test:
  which file imports what, which call takes a literal, which form a statement
  may take.
- Build it as [Repository layout](CONTRIBUTING.md#repository-layout)
  describes: `overrides` in `biome.json`, or a GritQL plugin in
  `scripts/lint/`, and a planted fault in `scripts/lint.test.ts`. A pattern
  that matches nothing would otherwise switch the rule off unseen.
- Write a test for such a rule only when Biome cannot hold it cheaply:
  - the rule needs a value the code computes;
  - the rule counts across files;
  - Biome does not read the file: a generated bundle, a manifest, a workflow.
- Behaviour stays with tests: what the code returns, prints or sends.

## Generated files

- Follow [Generated files](CONTRIBUTING.md#generated-files).
- Follow [No package.json in the Claude Code plugin][no-package-json].

## Commits and pull requests

- [Commits](CONTRIBUTING.md#commits) states the format.
- A change that a plugin user can see is `fix` or `feat`, in the commit and in
  the pull request title. `build`, `ci`, `chore`, `docs`, `refactor` and
  `test` release nothing. Never put a user-visible change under them.
- Never force-push. Never amend a pushed commit. Take a newer `main` with a
  merge commit, then rebuild.
- Keep a pull request at 100 reviewable files or fewer, counted after the
  filters of `.coderabbit.yaml`. Split a larger change into pull requests.
  Never drop a part of the change to fit.
- A larger change that must release whole follows
  [Changes larger than one pull request](CONTRIBUTING.md#changes-larger-than-one-pull-request).

## Nothing about anyone's own setup

- No file, comment, test, commit, pull request, issue or review comment holds
  a fact about the setup of the maintainer or of your own run: a key, an
  account, which key or account ran something, a budget, an employer, the
  state of a machine, a local path, an installed tool.
- Describe work by what was done and measured: models, samples, dates, the
  shape of a request, commands and their output.
- [Continuous integration](CONTRIBUTING.md#continuous-integration) says what
  the scan reads and where CI runs it.

## Live runs

- Start no live run without the maintainer's word.
- With that word, run the live run yourself. Hand over only a step that
  needs the maintainer's own hands, such as a login.
- Never change a user's settings of a plugin or of a harness, their
  auto-update choice or installed plugin versions.

## Writing

- Tracked files, commits and pull request text are in English.
- A code comment explains a why that the code does not show.

[no-package-json]: CONTRIBUTING.md#no-packagejson-in-the-claude-code-plugin
