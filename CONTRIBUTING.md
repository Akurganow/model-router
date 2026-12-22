# Contributing

Report problems in
[the issue tracker](https://github.com/Akurganow/model-router/issues). Write
every commit as a [conventional commit](#commits).

## Repository layout

- `src/` holds the sources in three layers: `src/core/`, `src/utils/` and
  `src/adapters/<harness>/`. Tests and fakes sit in their layer's
  `__tests__/`, under `unit/`, `integration/` or `support/`.
  - `unit/` holds a test that calls one module's exports directly, also when
    it hands that module a fake. The file is named after the module. A test
    of a support module goes here too.
  - `integration/` holds a test that starts at an entry a harness or an
    adapter calls, such as `route` or an adapter's handler, and runs to a
    fake at the far edge. A file that holds both kinds goes here whole, and
    so does a test that reads a file the build writes.
  - `support/` holds fakes and helpers. A script in `scripts/` may import
    them; application code never does.
  - A file of `src/` or `scripts/` imports its own folder and the folders
    below it by `./`, and a file of another folder of `src/` or `scripts/`
    by an alias: `#core/`, `#utils/`, `#adapters/` or `#scripts/`. No rule
    checks the `./` half: a file that names its own folder by the alias
    passes the lint. The `imports` map in the root `package.json` holds the
    aliases, and a specifier keeps its `.ts` extension. `tsc` rejects that
    extension on an alias while `rewriteRelativeImportExtensions` is on, so
    `src/tsconfig.json` and `scripts/tsconfig.json` turn it off. The tests
    under `plugins/` import by relative path: `plugins/model-router-omp/`
    holds its own `package.json`, so the root map does not reach its tests,
    and the tests of the other plugins are spelled the same way.
  - `utils/` imports nothing from `core/` or an adapter. `core/` imports no
    adapter. An adapter imports no other adapter. No file of `src/` imports
    from `scripts/` or `plugins/`.
  - Biome enforces these bans. The `noRestrictedImports` overrides in
    `biome.json` ban the imports of `utils/` and of each adapter, and hold
    the folder bans that the list of core folders below names. In the
    source files of `src/core/`, a `noRestrictedGlobals` override bans the
    connection and timer globals and the global object, listing only the
    names that the type check accepts there, and a Node module imported
    without `node:` is an error. The core calls the fetch and the clock
    that its caller passes. Plugins in `scripts/lint/` ban an adapter
    import in `src/core/`, a `node:` import and a call of
    `AbortSignal.timeout` in the source files of `src/core/`, an import from
    `scripts/` in `src/`, the imports of `scoring/route.ts` that the list
    below bans, a computed `import()` in `src/`, an import from a
    `__tests__` folder in a source file of `src/`, a re-export in
    `src/utils/`, a shared skip reason spelled outside
    `src/core/output/reasons.ts` and a specifier that holds a `../` in
    `src/` and `scripts/`.
  - A ban on a file of `src/` names a banned file outside that file's folder
    by the banned file's alias: the ban on `src/utils/` reads `#core/**`. A
    relative path to the same file holds a `../` and falls to the plugin
    that bans every such specifier there. `plugins/` has no alias, so that
    plugin alone bans an import of it in `src/`.
  - An override replaces an earlier one of the same rule for its files, so
    an import ban that must hold under a narrower override is a plugin. An
    override's `plugins` list adds to the root list. The overrides read no
    import in a type position, `typeof import("…")` or `import("…").X`; the
    plugins that ban an import read it.
  - `scripts/lint.test.ts` plants one fault for each rule and checks that
    Biome reports it.
  - [AGENTS.md](AGENTS.md#a-rule-about-the-source-goes-to-biome-first)
    says when a new rule goes to Biome and when to a test.

  No tool checks the table below. Use it to place new code.

  | Code | Home |
  | --- | --- |
  | A routing concept that two or more adapters use | `src/core/` |
  | A general helper with two or more users | `src/utils/` |
  | Anything one adapter uses | that adapter's folder |
  | A test double or helper | `__tests__/support/` of the layer of the code it replaces |
  | A test that imports two or more adapters | `src/adapters/__tests__/integration/` |
  | A non-test file of `utils/` | Two or more users outside `utils/` |

  In the last row, tests and scripts count as users.
- `src/core/` holds one folder for each job. Where a line names an import
  ban, Biome holds it.
  - `brief/`: the task text that leaves the machine, condensed and masked.
  - `parts/`: the questions `tier` and `work`, the yes/no questions that can
    raise the tier level, their shared types and the pick rule. It imports only
    `parts/part.ts` and `utils/`.
  - `providers/`: the providers, the key holders, the paths, the values of the
    `gateway` setting with the paths each allows, the key names, `PATH_RULES`
    and the plan of attempts. `PATH_RULES` says for each path whose key it
    uses and which model name it takes. An attempt names its provider, its path
    and its key holder, and
    carries that holder's key. `collectKeys` and
    `collectKeysSync` hold the one rule that collects the keys, for a lookup
    that waits and for one that answers at once; `found_keys` in the Hermes
    plugin's `settings.py` walks the same order in Python, over the generated
    constants. It imports nothing from `scoring/`.
  - `scoring/`: the call. `route` asks the attempts in order and picks each
    part's level, `ask` sends one request. `provider-modules/` holds only provider
    modules, one for each provider. Each exports one `ProviderModule` constant
    named after the provider, with an `Endpoint` for `direct`, `openrouter` and
    `openrouter-us`, and for `direct-us` when the provider documents a
    US-only host of its own. An `Endpoint` holds the `url`, the wire `format`, the
    `model` and the `keyHeader` of its path. Each module writes its own
    addresses as literals, its OpenRouter address included.
    `provider-module.ts` holds the `KeyHeader`, `Endpoint` and `ProviderModule`
    types and `BEARER`, the key header that several modules use.
    `provider-registry.ts` holds `MODULES`, typed `Record<Provider, ProviderModule>`
    so that a provider without a module fails the type check, `hasOwnUsAddress`,
    which says whether a provider has a `direct-us` endpoint, and `endpointOf`,
    which `ask.ts` and `scripts/calibrate.ts` read. `formats/` holds the
    wire formats, `transport/` the request and its retries. `limit.ts` holds
    the routing limit: its duration, the signal that the clock aborts when it
    runs out, and the race of a handler's work against a deadline.
    `handler-deadline.ts` holds a handler's deadline. It imports nothing from
    `decision/` or `options/`. `formats/` imports only its own folder,
    `scoring/failure.ts`, `scoring/reply.ts`, `parts/part.ts`,
    `brief/brief.ts` and `utils/`. A file of `provider-modules/` imports no other file
    of `provider-modules/`. Only `provider-registry.ts` imports from `provider-modules/`. `route.ts`
    imports no wire format, nothing from `transport/`, nothing from
    `provider-modules/`, and neither `provider-registry.ts` nor `provider-module.ts`. No
    shared code branches on a provider's name: a difference that a provider's
    API forces is a field of `Endpoint`.
  - `decision/`: `scoreWork`, the entry every adapter calls, which reads the
    tier and work levels; the effort ladder; the slots; `outcomeOf`, which
    gives the slot, its model, the effort to set and the routing line of a
    scored task.
  - `options/`: the settings and the scope, with their report and dialog
    texts. `models.ts` reads the `models` setting, and `migrate.ts` holds the
    [migration ladder](docs/providers.md#the-migration-ladder).
  - `output/`: the routing line, its suffix and the shared skip reasons. It
    imports nothing from `scoring/` or `decision/`. A failure's mapping to
    its reason stays in `scoring/`.

  [The add-provider skill](.agents/skills/add-provider/SKILL.md) holds the
  steps of adding a provider. No check reads the skill, so a pull
  request that renames or moves a place it names changes the skill too.
- `plugins/model-router` is the Claude Code plugin.
- `plugins/model-router-omp` is the omp plugin.
- `plugins/model-router-openclaw` is the OpenClaw plugin.
- `plugins/model-router-hermes` is the Hermes Agent plugin: a Python shim
  that starts the generated Node bundle `route.mjs` once for each delegated
  task it scores.
  Its Python uses the standard library only, so it has no `pyproject.toml`
  and no requirements file. The builder writes its `plugin.yaml`,
  `constants.json` and `route.mjs`. The Python reads from `constants.json`
  what the TypeScript sources define, and holds on its own what they have no
  part in: the environment of the Node step and its log and failure texts.
  The names of the request to the Node step, of its reply and of the task
  parameters are spelled on both sides.
- `packages/model-router` is the npm package that OpenClaw and omp install.
  The builder writes it, and CI packs the committed tree. Never edit it by
  hand.
- `.claude-plugin/marketplace.json` is the Claude Code catalog.
- `.omp-plugin/marketplace.json` is the omp catalog. Each harness reads only
  its own catalog.
- `metadata/` holds the one hand-written source of the manifests, the
  catalogues and the README install region. `metadata/source.json` is the
  source, and `metadata/source.schema.json` checks it.
- `scripts/build.ts` reads the source and writes every generated file. It also
  builds the bundle of each plugin from `src/`. Each bundle holds all the
  code the plugin needs, so each plugin runs on its own.
- `scripts/build/` holds the renderers, one for each harness's manifest and
  catalogue and one for the README install region, and their shared helpers:
  the JSON writer, the schema check, the source loader, the values taken from
  `src/` and the list of generated files.
- `scripts/manifests.ts` lists the generated manifests that carry the plugin
  version. `node scripts/set-version.ts VERSION` writes the version `VERSION`
  to `metadata/source.json` only. `VERSION` stands for the new version, such
  as `0.14.0`. `node scripts/set-version.ts --check` fails when the source and
  a manifest differ.
- `.secretlintrc.yaml` holds the rules of the owner-setup scan. See
  [Continuous integration](#continuous-integration).
- `docs/harnesses.md` states how each harness loads a package, and the wiki's evidence pages hold the evidence.
  `docs/design.md` gives the reasons for the generated copies, the single
  version and the CI checks.
  `docs/providers.md` holds what the four plugins do the same way when they ask the scoring model.
- `evals/` and `scripts/evals.ts` run real harnesses against the plugins.
- `.agents/skills/` holds the project skills of the agents that work in this
  repository, and `.claude/skills` is a symbolic link to it. `.agents/rules/`
  holds their rule files, and `.claude/rules` is a symbolic link to it.

### Generated files

Edit metadata only in `metadata/source.json`. Then run
`node scripts/build.ts` and commit the generated files with the change.
Never edit a generated file by hand. CI fails when one differs from the
builder's output. `generatedFiles` in `scripts/build/copies.ts` lists the
generated files. A new bundle also goes into the exclusions of `biome.json`,
`.jscpd.json` and `.coderabbit.yaml`. In the root README only the region between
`<!-- install:start -->` and `<!-- install:end -->` is generated.
The npm README, `packages/model-router/README.md`, is generated whole.

### No package.json in the Claude Code plugin

The `plugins/model-router` folder holds no `package.json`. Claude Code
installs dependencies for a plugin whose root holds a `package.json` and a
lockfile. [docs/harnesses.md](docs/harnesses.md#package-files) states the
condition. The development tools therefore live at the repository root.

## Build and check

Run these commands from the repository root:

```sh
npm ci
npx lefthook install
node scripts/build.ts
claude plugin validate --strict plugins/model-router
node scripts/check-surface.ts
claude plugin test plugins/model-router
npm run check
```

- `npm ci` installs the development tools.
- `npx lefthook install` installs the two hooks of `lefthook.yml`, in a git
  worktree too. `npm ci` does not install them, because `.npmrc` runs no
  install scripts. Run it again when `lefthook.yml` gains a hook. Each hook
  refuses the commit when one of its checks fails:
  - `pre-commit` runs Biome and secretlint, the
    [owner-setup scan](#continuous-integration), on the staged files, and jscpd
    on the whole tree, untracked files included.
  - `commit-msg` runs secretlint and then the [format check](#commits) on the
    message.
- `node scripts/build.ts` writes the manifests, the catalogues and the README
  install region from `metadata/source.json`. It also builds the
  bundles from `src/` and writes the npm tree and the Hermes plugin's
  `plugin.yaml` and `constants.json`. The Claude Code bundle is
  `plugins/model-router/hooks/register.js`, and its shape is checked. The omp
  bundle is `plugins/model-router-omp/extension/index.js`, the only code omp
  loads. omp also loads the rule file
  `plugins/model-router-omp/rules/model-router-briefs.md`, which the builder
  writes. The OpenClaw bundle is `plugins/model-router-openclaw/index.js`, next
  to the generated manifest `openclaw.plugin.json` and to the setup entry
  `setup-api.js`, which registers the config migration. The Hermes bundle is the
  Node program `plugins/model-router-hermes/route.mjs`. Build before you
  validate or test.
- `claude plugin validate --strict plugins/model-router` lists the hooks and
  engine calls of the plugin. `--strict` fails on warnings too.
- `node scripts/check-surface.ts` compares that list with
  `tools/surface.json`.
- `claude plugin test plugins/model-router` runs the tests in
  `plugins/model-router/tests/`, with no network.
- `npm run check` runs these checks:
  - `tsc` type-checks `src/` and `scripts/`.
  - `node scripts/set-version.ts --check` checks that the plugin versions
    agree.
  - `npm test` runs the tests of `src/`, `scripts/` and every
    `plugins/model-router-*/tests` folder, each with a 60-second limit. CI
    runs the same script.
  - Biome runs with warnings as errors. Its rule `useLiteralKeys` is off:
    it asks for `a.b` where TypeScript's `noPropertyAccessFromIndexSignature`
    demands `a["b"]`.
  - jscpd fails on a block of TypeScript, JavaScript or Python that appears
    twice and reaches the `minTokens` and `minLines` of `.jscpd.json`. That
    file leaves out the bundles and the npm tree, which copy `src/` by design,
    and the git worktrees under `.claude/worktrees/`.
  - `npm run scan` runs the owner-setup scan on the whole tree, untracked files
    included.
- `npm run check` runs neither `claude plugin validate` nor
  `node scripts/check-surface.ts`. It runs no `claude plugin test` either.
- `npm run fix` formats the code and applies the safe lint fixes.

`npm run check:plugin-types` is described under
[Type declarations](#type-declarations).

`npm run check` does not run the Hermes plugin's Python tests. Run them with
any Python from 3.11 to 3.14:

```sh
python3 -m unittest discover -s plugins/model-router-hermes/tests
```

### Try the OpenClaw plugin from a checkout

Link the plugin folder in place of installing from npm:

```bash
openclaw plugins install --link ./plugins/model-router-openclaw --force --accept-capabilities
```

The link adds the folder to `plugins.load.paths`. The folder holds the generated
manifest and bundle, so run `node scripts/build.ts` before you link and after
each edit of `src/`. Then run `openclaw plugins reload model-router-openclaw`.
[docs/harnesses.md](docs/harnesses.md#openclaw-install-and-update) states the
link and reload commands.

## Type declarations

`npx tsc -p src` type-checks the sources. They declare the few mod types they
use, so they need nothing else.

`npm run check:plugin-types` runs `tsc -p .`, which type-checks the plugin
tests. The hooks and tests check against the declarations that Claude Code
writes into `plugins/model-router/.claude-plugin/types/` when it loads the
plugin. The root `tsconfig.json` extends the tsconfig written there.

1. Run `claude --plugin-dir plugins/model-router` once in an interactive session.
2. Quit the session.

No command writes the declarations without a session. CI therefore
type-checks only `src/` and `scripts/`.

## Calibration

```sh
node scripts/calibrate.ts <typesafe|openrouter> [model]
```

`scripts/calibrate.ts` is a developer tool, and Claude Code never runs it. It
needs Node 22.18 or 23.6 or later. Its first argument names the key holder:
`typesafe` for TypeSafe's own API, `openrouter` for the gateway. It
reads that holder's key from a masked prompt or from stdin. The prompt names
the URL that gets the key, for example
`openrouter API key for https://openrouter.ai/api/v1/systemone:`. The script sends
the labelled cases of `calibration.jsonl` to the endpoint that the
plugins use for that holder on its `direct` or `openrouter` path. It asks
neither US-only path. Add `--cases <file>` to send the cases of
another JSONL file of the same shape instead. Its optional second argument names the Jev
model and defaults to the plugin's default for the chosen path. It exits 1 when tier or work
agreement, each over the cases that carry its label, falls below 85%. This
script, `scripts/compare-rules.ts` and `scripts/evals.ts` warn on stderr when Jev
answers as another model than `FITTED_ON` in `scripts/jev-fit.ts`, the one the factors were fitted on.

After a refit on another Jev model, set `FITTED_ON` in `scripts/jev-fit.ts`
to that model. Change the fit sentence in
`plugins/model-router/docs/model-choice.md` in the same commit. A test keeps
the two equal.

Add `--record <file>` to write each case's labels, probabilities and yes/no
answers to a JSONL file. Then compare rule modules offline on that file:

```sh
node scripts/compare-rules.ts <record.jsonl> <rule.ts>...
```

`scripts/compare-rules.ts` scores each rule module named on the command line
with 5-fold cross-validation, fitting its parameters on the training folds
only. A rule module default-exports a `Rule`. In `scripts/rules/`,
`threshold.ts` and `doubt.ts` are helpers, not rules. The rule `current` is
the shipped pick on the score probabilities without the boost of the yes/no
answers, so it compares like with like against the other rules, which see only
those probabilities. It prints agreement, under-routing and over-routing for the
tier level and the work level.

A label names the smallest model that should get the brief, judged from the
brief alone. The tier texts do not decide a label: the labels are what tests
the texts. Neither does a pick of the shipped plugin: a pick is data about
the pick rule, not about the task. A new case in `calibration.jsonl` names its source, its license and
the basis of its label. A basis may quote a tier text as it stood when the label was
given. For a label that the brief supports both ways, set the array
`contested` to `["expected"]`, `["work"]` or both. Where blind annotators
differ, the highest vote is the label, and the case is marked the same way. A
case may leave out `work`: it then counts for the tier question only.

Fix a miss by rewording a tier text in `src/core/parts/tier.ts` or a
work-level text in `src/core/parts/work.ts`. Then rebuild with
`node scripts/build.ts`. Never lower the bar.

The masked prompt keeps the key out of command lines and shell history. Pipe
the key only from a source that keeps it out of the command line.

## Paid runs

A run that calls a paid model needs a question that no free check answers.
Jev calls, such as calibration, are cheap and exempt.
[The live-run skill](.agents/skills/live-run/SKILL.md) holds the procedure of
such a run, for an agent and for a person.

## Commits

Every commit is a [conventional commit](https://www.conventionalcommits.org),
because the release reads the commit types since the last tag. The
`commit-msg` hook of [Build and check](#build-and-check) refuses any other
message. It needs [cocogitto](https://docs.cocogitto.io)'s `cog`, and without
it lets the message pass with a note.

### Changes larger than one pull request

Some changes must release whole but exceed the pull request size limit that
[AGENTS.md](AGENTS.md#commits-and-pull-requests) sets. Such a change goes
through an `integration/<name>` branch cut from `main`. Each part is a pull
request into that branch and passes CI and review there. CI runs on a pull
request of any base, and `.coderabbit.yaml` adds the `integration/.*` bases
to the review. When all parts are in, the branch merges into `main` as every
pull request does, with a merge commit, never a squash. `cog.toml` sets
`ignore_merge_commits`, so the release counts the commits inside that merge.
The release workflow releases only a push to `main` whose `ci` run passed, so
that merge is the change's one release. The final pull request into `main`
holds every part, so it can exceed the size limit. It is the one exception:
each of its parts was reviewed in its own pull request.

## Dependencies

`package.json` and `package-lock.json` pin every dependency to an exact
version. `.npmrc` installs a version 14 days after its release at the
earliest, and it runs no install scripts. These settings need npm 11.10.0 or
later. `npm ci` refuses an older npm, which would ignore the window.

Renovate (`.github/renovate.json`) keeps every pinned version current:

- the development tools
- Claude Code for CI and the evals
- omp for CI and the evals, at two pins: the minimum the README names and the
  latest release
- OpenClaw for CI
- Hermes Agent for CI
- Bun
- the actions, and the `uv` that `setup-hermes` installs

Renovate proposes updates after the same 14 days, once a week: one pull
request per group, and a separate one for a group's major updates
([`separateMajorMinor`](https://github.com/renovatebot/renovate/blob/026bc94a7c9e1ba4dbb748afb7b0a19e7779729d/docs/usage/configuration-options.md#L5165-L5166)).
The config extends Renovate's
[`config:best-practices`](https://docs.renovatebot.com/upgrade-best-practices/)
without two of its presets.
[`security:minimumReleaseAgeNpm`](https://github.com/renovatebot/renovate/blob/f434daa935529736201aa6ec4e376eb2047009d8/lib/config/presets/internal/security.preset.ts#L65-L70)
would lower the wait for npm packages to 3 days. Weekly lock file maintenance
regenerates whole lockfiles, and Renovate checks no release age for the
packages it brings
([`lockFileMaintenance`](https://github.com/renovatebot/renovate/blob/f434daa935529736201aa6ec4e376eb2047009d8/docs/usage/key-concepts/minimum-release-age.md#L688-L697)).
It reads security fixes from the repository's Dependabot alerts and proposes
them at any time with no age delay
([`vulnerabilityAlerts`](https://github.com/renovatebot/renovate/blob/026bc94a7c9e1ba4dbb748afb7b0a19e7779729d/docs/usage/configuration-options.md#L5484-L5496)).
For a dependency of the root `package.json`, a fix younger than 14 days gets
a pull request whose lockfile update fails, because the age rule in `.npmrc`
refuses the version. A retry passes once the fix is 14 days old. A bump of a
pin under `.github/actions/` is a `ci` commit and releases no version, because
only CI and the evals install those pins.

Renovate writes the npm lockfiles with npm 11, set by `constraints` in
`.github/renovate.json`. npm 12 refuses `npm install --package-lock-only` for
a package with bundled dependencies
([npm/cli#9800](https://github.com/npm/cli/issues/9800)). A rule there stops
Renovate from raising the constraint. Remove the constraint and that rule
together once an npm release fixes that issue.

Four pins follow the latest release, so Renovate raises them 7 days after a
release, on any day of the week. Two of them are in the `setup-openclaw`
action that installs OpenClaw for CI only:

- OpenClaw itself. CI installs the latest OpenClaw release.
- The npm that OpenClaw bundles there. OpenClaw pins an exact npm, and the
  action overrides it with a newer npm release when the pinned one carries
  advisories.

The action installs from a copy under the runner's temp folder, so no
`node_modules` folder lands in the checkout. The lockfile locks every package
by digest, and no install script runs.

Hermes Agent is the third such pin. The `setup-hermes` action installs it for
CI only. CI installs the latest Hermes release at its tag and checks the
commit the tag points at, so a Renovate rule raises the tag and the commit
together. The action clones Hermes under the
runner's temp folder, and `uv sync --frozen --no-build` installs only the
wheels that Hermes's own `uv.lock` locks, so no package runs code at install
time. The `uv` it uses and the action that installs `uv` keep the 14-day rule.

The latest omp pin is the fourth. The `setup-omp` action installs omp for
CI and the evals from one of two folders, and each folder's `bun.lock` locks
every package by digest:

- `latest/` pins the latest omp release.
- `minimum/` pins the oldest omp the README supports, and Renovate leaves it
  alone. To raise it, a person edits `minimum/package.json`, runs
  `bun install --ignore-scripts` in that folder to refresh `bun.lock`, and
  raises the version in the root README's harness table and in the Install
  section of the omp guide in the same pull request. A test fails when the pin
  and either file differ.

The Bun that both pins run on keeps the 14-day rule. When a new omp needs a
newer Bun, its pull request fails at `omp --version` with omp's own message,
and a person raises Bun in that pull request.

CI fails on any of these:

- an open advisory against a package of the root lockfile
- a package of that lockfile without a valid registry signature
- a pull request that adds a vulnerable dependency
- a pull request that adds a license outside the permissive list in
  `.github/workflows/dependency-review.yml`

The license check exempts some packages by name, and no plugin ships any of
them:

- Claude Code and its platform packages, and the packages of the OpenClaw
  install whose license is off the list. Only CI installs them, in
  `.github/actions/setup-claude-code` and `.github/actions/setup-openclaw`.
- six packages that secretlint, a development tool of the root lockfile,
  brings in

Any other package with an off-list license still fails the check.

## Continuous integration

CI runs these checks:

- the tests
- `claude plugin validate --strict plugins/model-router`
- `node scripts/check-surface.ts`, which checks that the hooks and engine
  calls of the plugin match `tools/surface.json`
- `tsc -p src` and `tsc -p scripts`
- `biome ci`
- `jscpd`
- Anthropic's plugin policy scan, with the prompt in `.github/policy/`. It skips
  drafts, so keep a pull request as a draft while it changes.
- the generated-file check, on Ubuntu and macOS
- the install of the Claude Code and omp plugins from the checkout, once per
  omp pin, and a check that omp loads the plugin
- the `package` job: it packs `packages/model-router` and compares the packed
  files with its `files` list, checks the publish with a dry run, and installs the
  tarball into the pinned OpenClaw and into each pinned omp, which must load it
- the `hermes` job: it runs the Hermes plugin's tests on Python 3.11 and 3.14,
  validates the plugin with the pinned Hermes, installs it from the checkout,
  and runs the tests again under Hermes's interpreter
- the owner-setup scan, `npm run scan`: secretlint looks for home paths, keys
  and tokens in the tree and masks what it finds

Merge a pull request only when all of them pass. GitHub's merge button does not
wait for every one.
[docs/design.md](docs/design.md#ci-checks-the-copies-and-the-installation)
says what the last four check and why. A test that needs a home path or a
key-shaped sample builds it at run time, so the scan does not flag the test.

A new hook or engine call changes what Anthropic's directory and users see.
Update `tools/surface.json` and the surface table in
[plugins/model-router/README.md](plugins/model-router/README.md) in the same
change.

## Publishing to npm

The release workflow publishes `@akurganow/model-router` with npm trusted
publishing, so no token is stored. The `publish` job runs when the release job
ends on a version commit, and only when the repository variable `NPM_PUBLISH`
is `true`. A release starts it twice: after the bump, and after the version
commit's own `ci` run, when it publishes only what the first run missed.

The owner publishes the first version by hand from its tag, because npm
accepts a trusted publisher only for a package that exists. Then, within 2
days before a release that publishes:

1. Set a trusted publisher in the package's settings on npmjs.com for this
   repository and the workflow file `release.yml`.
2. Set `NPM_PUBLISH` to `true`.

A trusted publisher that sees no publication within 2 days of its setup
expires. Set it again if that happens. Every later version publishes from CI.
