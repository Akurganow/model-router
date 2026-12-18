# Rules for agents

These rules bind every coding agent that works in this repository.
`CLAUDE.md` is a symbolic link to this file, so both names give one text.

[CONTRIBUTING.md](CONTRIBUTING.md) holds the rules for every contributor.
This file adds what an agent gets wrong without being told, on any task. A
rule for one kind of file is a rule file in `.agents/rules/`, and a procedure
is a skill in `.agents/skills/`. `.claude/rules` and `.claude/skills` are
symbolic links to those folders.

## Read first

- Before a change:
  - [Repository layout](CONTRIBUTING.md#repository-layout) and
    [Build and check](CONTRIBUTING.md#build-and-check);
  - the README of each plugin it touches.
- Look up when the case comes:
  - [docs/clients.md](docs/clients.md) for a harness fact, by its headings,
    never whole.
  - [docs/design.md](docs/design.md) when the build or CI changes.
  - In CONTRIBUTING.md: [Calibration](CONTRIBUTING.md#calibration) for a tier
    or work text, [Dependencies](CONTRIBUTING.md#dependencies) for a pin,
    [Type declarations](CONTRIBUTING.md#type-declarations) for the plugin
    tests,
    [Try the OpenClaw plugin from a checkout](CONTRIBUTING.md#try-the-openclaw-plugin-from-a-checkout)
    to run OpenClaw on your edit, and
    [Publishing to npm](CONTRIBUTING.md#publishing-to-npm) for a release.
- Read when the work comes to it:
  - `.agents/rules/tests.md` for a test;
  - `.agents/rules/documents.md` for a Markdown document;
  - `.agents/rules/plugin-skills.md` for a skill that ships with a plugin;
  - the `pull-request` skill before a push, for a pull request text, before
    a pull request is called ready to merge, and after a merge;
  - the `live-run` skill for a live run;
  - the `add-provider` skill to add a provider.

## Glossary

Each word below has one meaning in this repository. The last column names a
reading that went wrong before.

| Term | What it is | What it is not |
| --- | --- | --- |
| provider | The company whose model scores a task: `typesafe`, `openai`, `google` or `perplexity`. | Not OpenRouter. Not the company whose model a subagent runs on. |
| gateway | OpenRouter as a second way to reach every provider. The `gateway` setting says in which order the paths are tried. | Never a provider, and no module of its own: each provider's module holds its OpenRouter address and model names. |
| path | One way to a provider: `direct`, the provider's own API, or `openrouter`. | Not a setting: the `gateway` setting picks the paths. |
| key holder | Who issued a key: a provider, or `openrouter`. | Not always the provider: on the `openrouter` path the holder is `openrouter`. Not a sign-in: scoring takes an API key, never a login's token. |
| scoring model | The model that answers the plugin's questions about a task. | Not the model a subagent runs on. Not System One or Decisions: those name APIs and their wire formats. |
| task | One routed unit of work: an Agent tool call, an omp batch item, a `sessions_spawn` call or a `delegate_task` task. | Not an agent session, and not the work a person gives one. |
| brief | The text the main agent writes for a subagent. | Not the assignment one agent session gives another. |
| task text | The brief as it leaves the machine: condensed and masked. | Not the brief as written. |
| brief text | The plugin's fixed advice to the main agent on how to write a brief. | Not a brief, and not the text of one. |
| tier | The score question of how much judgment a task needs. | Not a model and not a price class: its level picks a slot. |
| work | The score question of how much work a task takes. | Not the effort: its level picks the effort from the ladder. |
| level | The answer to a score question: 0, 1 or 2. | Not a slot, a model or an effort: a level only picks one. |
| slot | `small`, `middle` or `large`: where a tier level takes its model. Claude Code fills the slots with `haiku`, `sonnet` and `opus`. OpenClaw and Hermes read the `small_model`, `middle_model` and `large_model` settings. omp uses the model roles `smol`, `midl` and `slow`. | Not a model: a task at an unset slot keeps the harness's model and still gets its effort. Never the main session's model. |
| agent role | The description of the agent that the scoring model reads with the task. | Never the bare name of an agent type. Not a model role. |
| model role | omp's name for a model the user chose, such as `smol`, `midl` or `slow`. | Not a model: in omp the plugin picks a model role and never a model. Not an agent role. |
| scope | The setting that says which calls a plugin routes. Its `core` value, the default, is the narrow set that each plugin README lists. Its `extended` value adds the calls of other agents whose model nobody set. | No value routes a call that names a model. Hermes has no scope. |
| core | The shared code in `src/core/`. | Not the `core` value of `scope`: the two have nothing in common. |
| default | What a setting reads as when nothing is stored. It keeps the behaviour of a user who updates. | Not what setup recommends to a new user. |
| parity | The same settings, defaults, wording and setup steps in every harness, as a user sees them. | Not the same mechanism: each adapter uses what its harness offers. No reason for tangled code, and no leave to differ without a harness fact. |
| harness | Claude Code, omp, OpenClaw or Hermes. | Not this repository's code for it. The harness neither routes nor skips. |
| adapter | This repository's code for one harness, in `src/adapters/`. | Not the harness's own source: "OpenClaw code" is OpenClaw's, never the adapter. |
| plugin | What a user installs for one harness: its adapter bundled with the core. | Not the harness: the plugin routes and skips, and the harness does neither. |
| skip | A task left to run as it would without the plugin. The skip line gives the reason. | Not an error: a skip fails no task. |
| gate | A condition an adapter checks before scoring. | Not a guard: a gate only skips routing and blocks nothing. |
| live run | A run that starts a real harness with a plugin. | Not a test and not a calibration. |
| eval | A live run that `scripts/evals.ts` drives. | Not a unit test: it starts a real harness. |
| calibration | The labelled cases that `scripts/calibrate.ts` sends to the scoring model. It starts no harness. | Not a live run, and no run of the `claude` agent. |
| paid run | What [Paid runs](CONTRIBUTING.md#paid-runs) covers. | Not every run that costs something: that section names what is exempt. |
| evidence | The source of one harness fact, kept on the harness's evidence page of the wiki. | Not text for a tracked document: `docs/clients.md` states the fact alone. |
| run record | The wiki entry of one live run. | Not evidence of a harness fact, and not text for a tracked document. |
| generated file | A file that `scripts/build.ts` writes: a manifest, a catalogue, a bundle, the npm tree. | Not a source, so never edited by hand. |
| bundle | One plugin's built code, a generated file. | Not duplication: one change of `src/` shows in a diff once for each bundle. |
| release | A plugin version that the release workflow cuts on `main` from the `fix` and `feat` commits since the last tag. | Not one part of a larger change, and not a merge into an `integration/` branch, which releases nothing. |

## What the plugins do and never do

- They route subagents only. They never change the model of the main session.
- They never override a model or an effort the user set for a call or for
  all subagents, with two exceptions that each plugin README lists. Under the
  `extended` scope the routed effort replaces one that an agent's definition
  or config entry sets, and in Claude Code the routed model replaces the
  definition's model too. In Claude Code the routed model outranks
  `CLAUDE_CODE_SUBAGENT_MODEL`.
- They track no spend and no cost budget.
- They set the model the user chose for a slot and never check that it can
  run: the harness reports a failure. Asking the harness whether a slot is
  set is not such a check.
- They migrate a stored setting by code only through
  [the ladder](docs/providers.md#the-migration-ladder). A value that no step
  can read skips routing with
  [the setup line](docs/providers.md#a-setting-that-is-not-valid), except in
  Claude Code, which
  [hands the plugin the default](plugins/model-router/README.md#a-stored-value-outside-an-options-list)
  in its place.
- They hold no code for a job that a text instruction to an agent can do. A step in a skill replaces a tool that lists or sets what the harness owns.
- The routing code is TypeScript in `src/`: the questions, the pick rule,
  the ladder, the slot choice and the line. The Python of the Hermes plugin
  reads Hermes's state, runs the gates that need it, and applies the answer,
  or the model of a level the task sets. Add nothing else to it.
- The effort ladder is one table in the core.
  [model-choice.md](plugins/model-router/docs/model-choice.md) explains it.
- No code of the core branches on the name of a harness, a provider or a
  model, and no shared file names a type or a field after one. A difference
  that one of them forces is data, stated once with its fact.

## Four harnesses, one behaviour

- The Claude Code, omp, OpenClaw and Hermes plugins behave the same wherever
  the harness allows: settings, defaults, wording and setup steps.
- When you plan or make a change to one adapter, look at the other three.
  Change them in the same pull request, or say in its text why one differs.
  A check of the change covers each harness it touches.
- Shared logic lives once.
  [Repository layout](CONTRIBUTING.md#repository-layout) says where.
- A claim about a harness needs a source. The rules for a Markdown document
  say where the fact and its evidence go.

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
- Never change a user's settings, auto-update choice or installed plugin
  versions.

## Writing

- Tracked files, commits and pull request text are in English.
- A code comment explains a why that the code does not show.

[no-package-json]: CONTRIBUTING.md#no-packagejson-in-the-claude-code-plugin
