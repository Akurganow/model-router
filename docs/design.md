# About this repository's design

This page explains why the repository is built the way it is.
The harness facts behind each reason are in [How each harness loads a package](harnesses.md), and their evidence is on the [wiki's evidence pages](https://github.com/Akurganow/model-router/wiki#evidence-pages).
Every other fact here names its kind: a file or a run of this repository's CI, or documentation read on 2026-11-05.
The build follows the one-source principle of the public repository [Akurganow/pegboard](https://github.com/Akurganow/pegboard).

## One source for every copy

The harnesses read the same facts from different files.
Claude Code reads `.claude-plugin/plugin.json` and the catalogue `.claude-plugin/marketplace.json` ([Claude Code](harnesses.md#manifest), [catalogue](harnesses.md#catalogue)).
omp reads the `omp` block of `package.json` and the catalogue `.omp-plugin/marketplace.json`, with `.claude-plugin/marketplace.json` as a fallback ([omp manifest](harnesses.md#omp-manifest-and-settings), [omp catalogue](harnesses.md#omp-catalogue)).
OpenClaw reads `openclaw.plugin.json` at the plugin root and the `openclaw` block of `package.json` ([OpenClaw package files](harnesses.md#openclaw-package-files)).
Hermes Agent reads `plugin.yaml` at the plugin root ([Hermes package files](harnesses.md#hermes-package-files)).
So the plugins have six generated manifests and catalogues, and each repeats the name, the licence, the links and a description.
Anthropic's directory reads the privacy policy URL from `plugin.json` only, and omp's catalogue entry carries its own copy ([Claude Code](harnesses.md#manifest)).
Every manifest carries the version, and of the two catalogues only omp's does, because omp upgrades only entries that declare one ([omp install and update](harnesses.md#omp-install-and-update)).
`scripts/manifests.ts` lists the files that carry it.

A copy kept by hand drifts from its source, and nothing notices until a user does.
So `metadata/source.json` is the only hand-written source of the facts those files repeat.
`metadata/source.schema.json` checks its shape.
The source holds no value list.
The value lists in the manifests come from `src/`, so a manifest cannot offer a value the code does not know.
The setting texts are prose, so a test holds them to `src/` instead.
Each names every value of its setting.
Each character limit in the source states the number `src/core/brief/brief.ts` enforces.

`scripts/build.ts` reads the source, and the renderers in `scripts/build/` write each copy.
It writes the Claude manifest, both catalogues and the omp `package.json`.
It writes the OpenClaw manifest `plugins/model-router-openclaw/openclaw.plugin.json`.
It writes the Hermes manifest `plugins/model-router-hermes/plugin.yaml`, which holds JSON text, and `constants.json` beside it.
It fills the install region of the root README between `<!-- install:start -->` and `<!-- install:end -->`, with one section for each harness.
It builds the bundles from `src/`: the Claude Code hooks module, the omp extension, the OpenClaw entry `plugins/model-router-openclaw/index.js` with its setup entry `plugins/model-router-openclaw/setup-api.js`, which registers the config migration, and the Node program `plugins/model-router-hermes/route.mjs` that the Hermes shim starts.
Nobody edits a generated file by hand, and [CI](#ci-checks-the-copies-and-the-installation) fails when one differs from the builder's output.

Claude Code and omp need their own files, so one file could not serve both.
Claude Code stops loading a plugin whose `userConfig` option holds an unknown key ([Claude Code](harnesses.md#manifest)).
omp reads settings from a different block with a different schema, and it limits names to letters, digits, hyphens and dots ([omp manifest](harnesses.md#omp-manifest-and-settings), [omp catalogue](harnesses.md#omp-catalogue)).
The source keeps the shared facts once, and each renderer shapes them for one harness.

Each plugin needs a bundle, because Claude Code loads a hooks module that imports nothing outside the plugin folder except `claude-code` ([Claude Code](harnesses.md#hooks-module)).
The builder bundles all the code a plugin needs into its one file, so each plugin runs on its own.

**The npm tree.**
OpenClaw and omp both install the npm package `@akurganow/model-router`, so one folder serves both: `packages/model-router/`.
The builder writes its `package.json` and `README.md` from the source.
It copies every other file byte for byte from a plugin folder: the licence, both bundles, the omp rule file, the OpenClaw manifest and the skills.
Nobody edits the tree by hand, and the `check` job fails when it differs from the builder's output.
OpenClaw's skills sit in `openclaw-skills/`, apart from `skills/`, because omp reads `skills/` of any package it installs ([omp manifest and settings](harnesses.md#omp-manifest-and-settings)).
Each harness then finds only the skills written for it ([OpenClaw package files](harnesses.md#openclaw-package-files)).
The one package carries one version for both harnesses.

Three alternatives lost.
Checking only the version, as `node scripts/set-version.ts --check` did before, left every other repeated fact to drift.
One command per kind of copy leaves a contributor to remember which command follows which edit.
A CI job that commits the copies back would put changes on `main` that no pull request showed.

## One version for every manifest

Claude Code gives users a new copy only when the plugin's version changes ([Claude Code](harnesses.md#install-and-update)).
omp upgrades only catalogue entries that declare a version ([omp install and update](harnesses.md#omp-install-and-update)).
A version moved by hand in one file leaves users of one harness on an old copy.
So the source holds the version once.

`node scripts/set-version.ts X.Y.Z` writes the version into `metadata/source.json`.
The builder carries it to every manifest.
Both commands run as the two `pre_bump_hooks` in `cog.toml`, before `cog bump --auto` makes the version commit.
The version commit therefore holds the new version in every manifest and a bundle built from the released `src/`.
One release covers every plugin, so one version fits all.

`node scripts/set-version.ts --check` stays and checks the source and every manifest.
It catches a manifest changed by hand and a source bumped without a build.
`npm run check` runs it.

## CI checks the copies and the installation

CI runs these checks without a model.
The `check` job runs on Ubuntu and macOS.
The `install` job, the `package` job and the `hermes` job run on Ubuntu.
The `scan` job runs on every change.

**Regeneration.**
The `check` job reruns `node scripts/build.ts`.
It fails when `git status --porcelain` shows a changed or untracked file.
The failure message names `node scripts/build.ts`, the command that repairs it.
`git status --porcelain` also catches a generated file that was never committed.
Running on both systems means a copy that differs by system fails on one of them.

**Installation.**
The `install` job installs the Claude Code and omp plugins from the checkout, with the commands that `evals.yml` runs.
The job runs no build, because a user installs the committed files.
Claude Code runs `claude plugin marketplace add "$PWD"` and `claude plugin install model-router@model-router`.
omp runs `omp plugin marketplace add "$PWD"` and `omp plugin install model-router@model-router`.
Those commands install from the checkout with no account signed in.
The job runs once per omp pin: the minimum omp the README names, and the latest omp release.
The README promises the minimum, and a user who installs omp today gets the latest.
After the omp install, `scripts/check-omp-load.ts` starts omp in rpc mode with a stub model and asks for the commands.
The plugin's commands come back only when omp loaded its extension, so the check proves the load and not only the install.
The check then starts omp again and sends one prompt to a stub server on the runner.
It passes when the request holds the brief text in a system message, so omp loaded the plugin's rule file too.
The evals workflow keeps its secrets for the step that runs cases ([Claude Code](harnesses.md#install-and-update), [omp](harnesses.md#omp-install-and-update)).
Before the installs, the job runs `claude plugin validate --strict` on the plugin and on the Claude catalogue.
Both an unknown field and a missing catalogue description raise warnings, and `--strict` fails on warnings ([Claude Code](harnesses.md#catalogue), [validate](harnesses.md#validate-and-test)).
A validate run on the plugin applies none of the plugin directory's rules for hooks modules ([Claude Code](harnesses.md#validate-and-test)).
So validation alone does not show that a harness finds the plugin through the catalogue.
The install does: omp reads `.omp-plugin/marketplace.json` before the Claude catalogue ([omp catalogue](harnesses.md#omp-catalogue)).

**Package.**
The npm tree is committed, so the `package` job packs it as it stands.
It compares the files in the tarball with the `files` list of the tree.
It runs `npm publish --dry-run --force`, which packs and checks the package and sends nothing.
Between releases the tree carries the published version, so `--force` skips npm's checks of the version against the registry and of a prerelease's tag.
The release's `publish` job looks the version up on the registry before it publishes, and that publish runs without `--force`.
The dry run passes without a registry login, so it does not show that the registry would accept a publish.
It then installs the tarball into a pinned OpenClaw, and checks the install report and that the installed bundle registers its hook, tool and commands against a recording `api`.
It unpacks the tarball and installs the folder into a pinned omp, because omp installs a registry name, a git spec or a folder, not a tarball.
The job runs once per omp pin, as the `install` job does, and runs the same load check after the omp install.
Both harnesses keep their state and config under the runner's temp folder.
The OpenClaw pin and the latest omp pin track the latest release, and Renovate rules raise them ([CONTRIBUTING.md](../CONTRIBUTING.md#dependencies)).
The OpenClaw facts behind these steps are in [OpenClaw install and update](harnesses.md#openclaw-install-and-update) and [OpenClaw entry and registration](harnesses.md#openclaw-entry-and-registration).

**Deviation: no Gateway in the package job.**
The job calls the installed bundle's `register()` on a recording API in each of OpenClaw's six registration modes.
It does not start a Gateway.
No workflow starts a Gateway, and this job calls no model.
`openclaw plugins inspect --runtime` loads the plugin in `tool-discovery` mode, where it registers only its config tool ([OpenClaw install and update](harnesses.md#openclaw-install-and-update)).
So the job shows that the bundle registers its hook, tool and commands in the modes that hold them, and nothing in the others.
It does not show that a running Gateway accepts them.

**Hermes.**
The `hermes` job runs on Ubuntu.
It installs the latest Hermes release at its tag and checks the commit the tag points at ([CONTRIBUTING.md](../CONTRIBUTING.md#dependencies)).
It runs the plugin's Python tests on Python 3.11 and 3.14, validates the plugin, installs it from the checkout and sets the backend ([Hermes CI](harnesses.md#hermes-ci)).
It then runs the tests again under Hermes's own interpreter, where one test compares the plugin's default route with Hermes's bundled default backend.
The plugin uses Hermes modules that Hermes does not publish for plugins, and the validate step warns about them ([Hermes install scan and validate](harnesses.md#hermes-install-scan-and-validate)).
So the job runs against the latest release, to catch a release that moves one.
No workflow starts a Hermes session, and this job calls no model and sets no key.

**Publication.**
The release workflow waits until the whole `ci` run of a push to `main` has passed, and releases the commit that run tested, or leaves it to the `ci` run of a newer commit on `main`.
The version commit has a `ci` run of its own, and the release run after it creates a missing GitHub release and starts the `publish` job again.
When the newest version is still missing on GitHub or npm, re-run the `ci` run of its version commit, within the 30 days GitHub allows.
The `publish` job uses npm trusted publishing and no stored token.
It publishes only while the `NPM_PUBLISH` variable is `true` and the registry lacks the version, so a rerun does nothing.
[Publishing to npm](../CONTRIBUTING.md#publishing-to-npm) has the conditions and the first publication by hand.

**Download cache.**
Each job restores the downloads of npm, Bun and uv from a GitHub Actions cache, so with unchanged lockfiles those installs fetch no package from a registry.
A registry download can fail, and npm treats a failed download of an optional dependency as success.
Biome, esbuild, jscpd and TypeScript ship their binaries as optional platform packages, so such a failure shows only when a later step runs them.
So after the root `npm ci`, the `check` job, the release job and the evals run each of these binaries that the job uses once, and a missing binary sends `npm ci` once more.
npm keys its cache on the lockfiles the job installs, and checks every cached tarball against the lockfile's digest when it reads it.
Bun and uv check a digest only when they download, so a cache must hold only what an installer wrote.
`setup-omp` saves Bun's cache right after the install, because the evals job that uses it later runs a model session.
`setup-uv` saves its cache folder and the Pythons at the end of the `hermes` job, which runs no model session.
The steps there after the install are the plugin's tests, whose `uv run` downloads the Python 3.11 that the cache keeps, and the pinned Hermes, which keeps its own uv cache under the Hermes home.
uv's cache key hashes `.github/actions/setup-hermes/action.yml`, so a new Hermes or uv pin saves a new entry.
A pull request's run saves only to its own scope, which `main` never reads, so the release reads only entries saved by runs on `main`.
The Hermes clone, `hermes plugins install`, which builds Hermes's own runtime with its own uv cache, the tool downloads of the setup actions, `npm audit` and `npm audit signatures` still need the network.

**Owner-setup scan.**
The repository is public.
The `scan` job checks the added lines of a pull request and every generated file for two markers.
One is an absolute home path, in the macOS, Linux or Windows form, also after `file://`.
The other is a key-shaped string with the `sk-` or `Bearer` prefix that the redaction in `src/core/brief/brief.ts` masks.
The scan keeps these two of the redaction's shapes because the others, such as a password in a URL, also match the repository's own texts.
A new shape joins the scan only when no text in the repository has to contain it.
Paths written from `~` pass.
The `Bearer` rule departs from the redaction on purpose.
The redaction masks any token after `Bearer`, in any case.
The scan also ignores case, but it needs a token of 16 or more characters with a digit.
Without that, the manifest's "the bearer token" and the masked form `Bearer ***` would fail it.
When a push names a base the clone lacks, the scan reads what HEAD adds over its merge base with `origin/main`.
When that merge base is HEAD itself, or `origin/main` is absent, it reads only the last commit, and its note says so.
Run locally without `--base`, the scan reads what the branch adds over its merge base with `origin/main`.
The builder rewrites generated files whole, so the scan reads each of them in full.

## What this repository does not take from pegboard

Pegboard releases each package on its own and keeps more tools around its builder.
This repository releases one version for every plugin, so three of its practices have no work to do here.

**Per-commit rebuild and commit-message checks.**
Pegboard runs its builder on each pull request commit that changes a package, and checks those commit messages.
Its release counts the commits and builds that touch a package's paths.
A build that lands in a later commit leaves the earlier commit with nothing to release.
Here `cog bump` rebuilds everything in the version commit, and one version covers every plugin.
No package's build can land in a later commit, so no per-commit run is needed.
The local `commit-msg` hook from `cog.toml` stays, and CI adds no message check ([CONTRIBUTING.md](../CONTRIBUTING.md#commits)).

**Icons rendered from SVG.**
Pegboard keeps an SVG source for each icon and renders the PNG on every build with one pinned renderer.
That needs a pinned version, a digest and an exclusion from the tree comparison.
Here only the Claude plugin has an icon, the committed file `plugins/model-router/.claude-plugin/icon.png`.
A render step for one file costs more than it saves.

**`jq` and `doctoc`.**
Pegboard fills its README regions and tables of contents with `jq` and `doctoc`, then runs a separate builder.
It splits them because its release job has `jq` and no Node.js.
Here the release job sets up Node.js, and `cog.toml` calls `node` in its hooks.
The Node builder fills the one README region.
The README has no generated table of contents, so `doctoc` has nothing to do.
One command, `node scripts/build.ts`, repairs every copy.
