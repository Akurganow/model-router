# model-router for Claude Code

A [Claude Code](https://code.claude.com/docs) plugin that picks a model and an
effort for the subagents it routes. It asks a scoring model, on the provider's
own API or through OpenRouter, how much judgment the task needs and how much
work it takes. It then sets the subagent's `model` and `effort`.

This plugin is a mod: a plugin whose `hooks/hooks.json` has a
[`modules` key](https://github.com/Akurganow/model-router/blob/main/docs/harnesses.md#hooks-module).

## What it does

- It scores each Agent call it routes through the scoring model of the
  `provider` setting, [Jev](https://docs.typesafe.ai) from TypeSafe by default.
  The model reads the task and the role text, a short text about the agent in the
  request's `role` field. One request asks the tier question, how much judgment the task needs, and the work question, how much work
  it takes, and two yes/no questions that can raise the tier level, as
  [the judgment and visible questions](docs/model-choice.md#the-judgment-and-visible-questions)
  explain.
- It sets the model of the level, as [Models](#models) lists, and an effort from
  the effort ladder, as [Effort](#effort) says. One dim routing line per routed call shows
  the pick.
- The [`scope` setting](#scope) picks the calls it routes. A call that names an
  effort gets a model and keeps its effort.
- It fails open: a failure leaves the call unchanged, as
  [the skip causes](#troubleshooting) list them.
- The plugin changes a setting only when you pick a value in its dialog, type a
  command, or ask Claude to write `models`. [Change the settings](#change-the-settings)
  lists the three.

### What this plugin can reach

[Anthropic's guide to trusting a mod](https://code.claude.com/docs/en/plugins/mods/overview#decide-whether-to-trust-a-mod)
asks six questions. The answers for this plugin:

- **Acts on your machine as you?** No. It reads no files, writes no files of
  its own and starts no program.
- **Reads your secrets?** Only its own keys, which [Keys](#keys) lists.
  Claude Code hands it each key setting as a sensitive plugin option from secure storage.
  When a key setting is empty, the plugin reads the key from its variable. It reads a
  key only for a holder the `provider` and `gateway` settings allow. It reads two more environment
  variables, `CLAUDE_CODE_EFFORT_LEVEL` and, under `core`,
  `CLAUDE_CODE_SUBAGENT_EFFORT`, and only to see whether each is set. It
  never sends their values anywhere. It reads no file.
- **Sees your session?** The arguments of each Agent tool call. It sends the
  task, the description and the role of the agent. It reads `model`,
  `name` and `effort` to decide whether to route and whether to keep the
  caller's effort. It also sees which plugin started each spawn, to leave
  other plugins' spawns alone. It also sees the name, source and description of each agent
  Claude Code offers, to tell a built-in from a user or plugin agent and to
  describe it. It reads the spawn of each subagent and the requests the
  subagent then makes. Between calls it keeps only the latest source and
  description of each agent name, in memory.
- **Changes your session?** The `model` and the `effort` of the subagent. The
  plugin sets the `model` when the subagent spawns, and the Agent call stays as
  written. It sets `effort` on the subagent's own requests only
  when the call names none, `CLAUDE_CODE_EFFORT_LEVEL` is unset and, under
  `core`, `CLAUDE_CODE_SUBAGENT_EFFORT` is unset too. Under
  the [rules of the `extended` scope](#which-calls-are-routed), it replaces the one that the agent's
  definition or `CLAUDE_CODE_SUBAGENT_EFFORT` sets. A model without effort gets none. It adds [a short text](#the-brief-text) to the
  description of the `Agent` tool. It registers one tool the model can call,
  `mcp__model-router__config`. The
  tool reads the settings and opens the plugin's own dialog. It writes the `provider`, `gateway` and `scope` settings
  only after you pick a value there. The three commands write the same settings, and only from your own prompt. The
  model passes a value for `models` alone, and only at your request. It then
  writes `models` at once.
  [The commands and the tool](#change-the-settings) have the details.
- **Acts without asking you?** No. It approves nothing, and it denies only its
  own tool when your permission rules deny that tool. Your permission rules
  and prompts decide every call. Every setting change waits for your choice in
  the plugin's dialog, your own command or your request to write `models`.
- **Spends your usage?** No model calls on your plan. Up to four requests per
  routed call go to the provider you chose or to OpenRouter, each on its own key and on the host your `gateway` setting allows, as
  [What leaves the machine](#what-leaves-the-machine) counts them. An
  OpenRouter key may also pay for your chat models, and the scoring requests
  spend the same credit.

`claude plugin validate plugins/model-router` lists the same from the code.
This is the whole surface:

| Kind | Name | Why the plugin has it |
| --- | --- | --- |
| hook | `agent.offer` | Records which agents Claude Code offers, from where and with which description. It passes each offer on unchanged. |
| hook | `command.run{command=model-router:provider}` | Answers the `/model-router:provider` command. |
| hook | `command.run{command=model-router:gateway}` | Answers the `/model-router:gateway` command. |
| hook | `command.run{command=model-router:scope}` | Answers the `/model-router:scope` command. |
| hook | `session.start` | Registers the `mcp__model-router__config` tool, at session start and after each plugin reload. |
| hook | `agent.spawn` | Scores the brief and sets the subagent's `model` before it starts. |
| hook | `tool.call{tool=Agent}` | Passes the Agent call on unchanged and notes whether the caller set an `effort`. |
| hook | `tool.call{tool=mcp__model-router__config}` | Answers the `config` tool: the settings and the dialogs. |
| hook | `tool.describe{tool=Agent}` | Adds a short text on how to write a brief to the description of the Agent tool. |
| hook | `turn.step` | Sets the routed `effort` on the subagent's requests. |
| hook | `turn.complete` | Forgets that a finished subagent's first request already waited for the spawns in flight. |
| call | `$.clock.after` | The 10 s limit and the request's timers run on it, for example the retry wait. |
| call | `$.clock.sleep` | Bounds the wait of a subagent's first request for the spawns in flight, 1 s at most. |
| call | `$.config.set` | Writes the `provider`, `gateway` or `scope` setting, after you pick a value in the dialog or give a command with a value at your own prompt. Writes the `models` setting when the `config` tool gets a `models` text. |
| call | `$.env.get` | Reads `TYPESAFE_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `PERPLEXITY_API_KEY` and `OPENROUTER_API_KEY`, and whether `CLAUDE_CODE_EFFORT_LEVEL` and, under `core`, `CLAUDE_CODE_SUBAGENT_EFFORT` are set, the only variables the plugin reads. |
| call | `$.http.fetch` | Sends the request to `api.typesafe.ai`, `api.us.typesafe.ai`, `api.openai.com`, `us.api.openai.com`, `generativelanguage.googleapis.com`, `api.perplexity.ai`, `openrouter.ai` or `us.openrouter.ai`. |
| call | `$.tool.check` | Asks for the permission verdict of a call to the `config` tool. |
| call | `$.tool.register` | Registers the `config` tool. |
| call | `$.ui.ask` | Opens the plugin's dialog for a setting. |
| call | `$.ui.log` | Writes the routing line, and the request body to the debug log. |

`tools/surface.json` in the repository lists the same names, and CI compares
them with the validate output.

## Install

The install commands are under
[Claude Code in the root README](https://github.com/Akurganow/model-router/blob/main/README.md#claude-code).

Claude Code must be at or above the minimum version in
[the harness table of the root README](https://github.com/Akurganow/model-router/blob/main/README.md#model-router). The install
commands need the `claude` command-line tool. Every `claude plugin` line on this
page runs in a shell, whichever app you use.

## Set up

Pick one route: the two `claude` lines in
[the Claude Code section of the root README](https://github.com/Akurganow/model-router/blob/main/README.md#claude-code) are
the minimal one, and each route below also sets the settings and the keys.
Those two lines install the plugin without its keys.
After them, run `/plugin configure model-router@model-router` in a session to
set the keys.
After the route you pick, check the routing, as [Verify](#verify) says.

### Terminal

1. Run this line in a Claude Code session:

   ```text
   /plugin install model-router --marketplace Akurganow/model-router
   ```

2. Answer `y` to add the marketplace.
3. Pick the user scope.
4. Pick a `provider`, a `gateway` and a `scope` in the dialog.
5. Paste the key of your provider, your OpenRouter key or both into the dialog.
6. Run `/reload-plugins`, or start a new session.
7. Ask Claude to run the `model-router-setup` skill. It asks the provider, the
   gateway and the scope with buttons, writes your choices itself and checks
   the keys.

To reopen the dialog later, run
`/plugin configure model-router@model-router`.
[The other ways to change a setting](#change-the-settings) are the three
commands and `/config`.

**Install from a shell.** This line installs the plugin, sets `gateway` to
`auto` and saves the keys. It shows `TypeSafe key:`, then `OpenRouter key:`.
It reads each key you paste without showing it. Press Enter at a prompt to
skip a key you do not have. Only the line goes to the shell history, never a
key. The line is for zsh, the default shell on macOS.

```sh
claude plugin install model-router --marketplace Akurganow/model-router && read -rs 'TS_KEY?TypeSafe key: ' && echo && read -rs 'OR_KEY?OpenRouter key: ' && echo && printf '{"gateway":"auto","api_key":"%s","openrouter_api_key":"%s"}' "$TS_KEY" "$OR_KEY" | claude plugin configure model-router@model-router --values-stdin
```

To pick another `gateway` value, replace `auto` in the line. To use another
provider, change the line in three places:

- Add `"provider":"<value>"` to the JSON, with a value that
  [the provider command](#change-the-settings) takes.
- Replace `"api_key"` with the provider's setting in [Keys](#keys).
- Replace `TypeSafe` in the first prompt with the provider's name in the same
  table, so that the prompt names the key it reads.

In bash, replace `read -rs 'TS_KEY?TypeSafe key: '` with
`read -rsp 'TypeSafe key: ' TS_KEY`.
Replace `read -rs 'OR_KEY?OpenRouter key: '` with
`read -rsp 'OpenRouter key: ' OR_KEY`. The name you put in place of `TypeSafe`
applies to that prompt too.

Look for these two lines in the output:

```text
Successfully installed plugin
Configuration saved. Restart Claude Code to apply it.
```

Then run `/reload-plugins` in each open session, or start a new one. The
plugin reads the key when it loads.

<details>
<summary>Other shells, PowerShell included</summary>

Run this line in place of the one above:

```sh
claude plugin install model-router --marketplace Akurganow/model-router --config gateway=auto --config api_key=YOUR_KEY --config openrouter_api_key=YOUR_OPENROUTER_KEY
```

`YOUR_KEY` stands for your TypeSafe key and `YOUR_OPENROUTER_KEY` for your
OpenRouter key. To use another provider, add `--config provider=<value>`
and replace `--config api_key` with `--config <setting>`, the provider's setting
in the Keys table. Drop the `--config` pair of a key you do not
have. The line leaves the keys in your shell history and shows them in the
process list while it runs.

</details>

### VS Code

1. Run `/plugins` to open **Manage plugins**.
2. Add `Akurganow/model-router` on the **Marketplaces** tab.
3. Install `model-router` on the **Plugins** tab.
4. Pick a `provider`, a `gateway` and a `scope` in the form that opens.
5. Enter the key of your provider, your OpenRouter key or both.
6. Start a new session.

The gear icon on the plugin's row opens the form again. If the form does not
open, set the key as [Desktop app](#desktop-app) describes.

### Desktop app

1. Open a local session.
2. Choose **+**, then **Add plugins**.
3. Add the marketplace `Akurganow/model-router`.
4. Install `model-router`.

> [!WARNING]
> The desktop app cannot set a plugin's key yet.
> [Keys in the desktop app](#keys-in-the-desktop-app)
> says how to set it in the settings file.

## Verify

Send this prompt in a new session:

```text
Use the Agent tool with the general-purpose agent, and no model or name, to list the files in this folder.
```

The plugin then shows one routing line for the routed call. [An example](#the-routing-line)
is below.

This guide has not checked where VS Code or the desktop app shows the line.
If the line says `skipped, <cause>`, or no line appears, see
[Troubleshooting](#troubleshooting).

## Keys

| Key holder | Setting | Variable |
| --- | --- | --- |
| TypeSafe | `api_key` | `TYPESAFE_API_KEY` |
| OpenAI | `openai_api_key` | `OPENAI_API_KEY` |
| Google | `google_api_key` | `GEMINI_API_KEY` |
| Perplexity | `perplexity_api_key` | `PERPLEXITY_API_KEY` |
| OpenRouter | `openrouter_api_key` | `OPENROUTER_API_KEY` |

Each key setting is sensitive, and the plugin reads the variable when the setting is
empty. Claude Code keeps the keys in the system's secure storage.
[Where to get a key](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#keys) also says when a key counts as
set and which Google variable the plugins do not read.

### Keys in the desktop app

The desktop app cannot set a plugin's key yet. A key saved from a shell also
reads back empty after the app restarts.
https://github.com/anthropics/claude-code/issues/89749

When the setup skill asks how to add a key, pick "Write it to the settings
files myself" or "Same, open the files for me". Either button names the
variable and the user settings file, and you add the variable to its `env`
block. Until the bug is fixed:

1. Open `~/.claude/settings.json`.
2. Add the variable of each key you use to the `env` block, as the Keys
   table names it. This example sets a TypeSafe key and an OpenRouter key, with your keys in place of `YOUR_KEY` and `YOUR_OPENROUTER_KEY`:

   ```json
   {
     "env": {
       "TYPESAFE_API_KEY": "YOUR_KEY",
       "OPENROUTER_API_KEY": "YOUR_OPENROUTER_KEY"
     }
   }
   ```

3. Start a new session.
4. If you set `OPENROUTER_API_KEY`, run `/model-router:gateway auto` in the
   session.

The keys sit there in plaintext, and every process Claude Code starts can see
them.

Once the bug is fixed, move the keys, because the plugin never copies a variable
into a setting:

1. Save each key in the plugin's settings.
2. Delete those lines from the `env` block. While a line stands, its key
   reads as set even when the setting is empty.
3. Restart the app, then ask Claude to run the `model-router-setup` skill,
   which checks the keys.
4. Put back the line of each key that reads `unset`.

## Provider and gateway

The `provider` and `gateway` settings decide who receives each task.
By default, `provider` is `typesafe` and `gateway` is `direct`.
[The provider and the gateway](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-provider-and-the-gateway) lists the other
values, says which of them cost more and tells where each sends the task.
[PRIVACY.md](PRIVACY.md) says which company receives the task under each
value.

[The model of each request](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-request) also says which
Jev release the plugin asks for.

### The scoring model of each provider

The `models` setting names the scoring model of each provider.
[The `models` setting](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-models-setting)
lists its forms, its defaults, the OpenRouter names and the lines of the config
tool. It is a row of `/config`, where you type the text.

Claude Code hands `models` to the plugin as stored, because the option has no
list. A value that is not valid skips routing with
`models not valid: run setup`, as the other three harnesses do.

The config tool takes a `models` string and writes it at once, with no dialog,
at your request. A text that is not valid is refused with
`models unchanged: not valid: <entry>`.

### A stored value outside an option's list

Claude Code hands the plugin an option's default in place of a stored value that
the option's list does not hold. The stored value stays in the settings.
[The hooks module](https://github.com/Akurganow/model-router/blob/main/docs/harnesses.md#hooks-module)
holds the harness fact.

So the plugin never gets such a value, and Claude Code shows no
`<setting> not valid: run setup` line for it. This platform limit makes Claude
Code differ from the other three harnesses.
[A setting that is not valid](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#a-setting-that-is-not-valid)
holds the rule.

An install updated from an earlier version follows these rules:

- A stored `provider` of `auto`, `openrouter-first` or `openrouter` reaches the
  plugin as `typesafe`, on the direct path, with no setup line.
- A stored `openrouter` asked OpenRouter only. Beside a TypeSafe key, the plugin
  now sends the task text to TypeSafe's own API.
- With no TypeSafe key, every call then skips with `key unset`.
- To get the earlier requests back, set `gateway` to the value `provider`
  held. [Retired values of `provider`](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#retired-values-of-provider)
  gives the pairs.
- A missing `scope` counts as `core`, so an update changes no routing.

An older installed version that meets a stored `direct-us` or `openrouter-us`
gets the default `direct` from Claude Code, so it asks the provider's ordinary
host, or skips with `key unset` when the provider's key is not set.

## Scope

The `scope` setting says which Agent calls the plugin routes:

- `core` (default): the four built-in agents.
- `extended`: also every other Agent call that passes no model and no name,
  forks excepted. [Which calls are routed](#which-calls-are-routed) lists
  the cases.

## Change the settings

The plugin has the settings `provider`, `gateway`, `scope`, `models` and a key
for each provider and for OpenRouter. Set them in the install dialog. `/config` also changes `provider`, `gateway`,
`scope` and `models`.

Claude Code ignores plugin options in project and local settings. No project
can set `provider`, `gateway` or `scope`.
[The privacy policy](PRIVACY.md) says what the settings can and cannot change.

Three commands show or change a setting:

- `/model-router:provider [typesafe|openai|google|perplexity]`
- `/model-router:gateway [direct|auto|openrouter-first|openrouter|direct-us|openrouter-us]`
- `/model-router:scope [core|extended]`

Run a command with no value to print the current value. The gateway line
also prints the order, for example `gateway: auto (typesafe, then openrouter)`.
Run it with a value, for example `/model-router:scope extended`, to write the
setting and print the new value. Claude Code reloads the plugin when a setting
changes, so the new value holds from the next subagent call of the same
session.
[The setting commands](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-setting-commands)
says what a bad value or a refused write prints. A command writes only when
you type it at your own prompt. From any other origin a valid value writes
nothing, and the command prints the current value. When Claude runs a command
itself, the command's text tells Claude to call the tool below.

The tool `mcp__model-router__config` takes two optional inputs, `setting` and
`models`. A call that passes both is refused:

- With no input, it returns the provider line, the gateway line, the scope
  line, the models lines and the key lines, as
  [The config tool](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-config-tool)
  gives them. The tool never returns a key, its length or any part of it.
- With `provider`, `gateway` or `scope`, the plugin opens its own dialog. The current value
  comes first, and each label says what the value does. The plugin writes only
  the value you pick. It writes nothing for free text, for the current value
  or for a dismissed or interrupted dialog. It writes nothing where no dialog
  can open, such as `claude -p`. A written value, a refused write and a failed
  write get the reply the command gives.
- With `models`, a string, the plugin writes the text at once, with no dialog, at
  your request. A text that is not valid is refused with
  `models unchanged: not valid: <entry>`, and nothing is written.

The tool takes no key. Add a key in the plugin's settings: `/plugin` in the
terminal, or the plugin's gear icon in VS Code. The model never passes a
value for `provider`, `gateway` or `scope`. It passes one for `models`, at your
request. Your permission rules apply to the tool, as they do to the Agent call.
Calls run one at a time. The plugin reads the current value after the previous
dialog closes.

To be guided through the choices, ask Claude to run the `model-router-setup`
skill. It reads the settings and the key status through the tool, then asks
about the provider, the gateway, any missing key and the scope. For a retired
`provider` value, it proposes values of `gateway` and `provider`. It lists the
reasons routing is off and ends with a routing check. The skill lives in
[skills/model-router-setup/SKILL.md](skills/model-router-setup/SKILL.md).

## Models

The plugin has no setting for the subagent's model. Each level has a fixed one.
[The scoring model of each provider](#the-scoring-model-of-each-provider) is a
different setting.


| Level | Judgment the task needs | Model |
| --- | --- | --- |
| 0 | Lookup or transcription | `haiku` |
| 1 | Bounded judgment | `sonnet` |
| 2 | Open judgment | `opus` |

[Precedence](#precedence) lists what can replace the pick.

## Routing

The tier question picks the level. The plugin stays at level 1 unless an end
is clearly more likely.
[model-choice.md](docs/model-choice.md#the-pick-rule) explains the factors.

### Precedence

The plugin sets the subagent's model at `agent.spawn`, before Claude Code
resolves it. A model that a mod sets there replaces the Agent call's `model`
parameter, which Claude Code otherwise ranks above an agent definition's
`model` and `CLAUDE_CODE_SUBAGENT_MODEL`. So a routed model outranks
`CLAUDE_CODE_SUBAGENT_MODEL`.

These variables outrank the plugin:

- `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` makes Claude Code ignore the model a call
  or a mod passes, so the forced model wins.
- `CLAUDE_CODE_EFFORT_LEVEL` takes precedence over any `effort`. When it is
  set, the plugin leaves the effort of the subagent's requests as Claude Code
  chose it. The routing line then shows `env effort`.
- `CLAUDE_CODE_SUBAGENT_EFFORT`, your default effort for all subagents, keeps
  the effort in the same way under `core`, while under `extended` the routed
  effort replaces it. Claude Code reads it from v2.1.315.

An organization's `availableModels` list can also replace a blocked pick with
another model.

### Examples

The plugin needs no prompt of its own. It acts whenever Claude calls the Agent
tool. Three dispatches and what the plugin does with them:

1. "Copy this function into `utils.ts` exactly as given and run the tests."
   The task holds the exact code, so the model scores it level 0. The subagent runs
   on `haiku`.
2. "Check this diff against the five requirements in the spec and list what
   is missing." Bounded judgment over given material scores level 1,
   `sonnet`.
3. "Review the whole branch for design problems and propose a split." Open
   judgment scores level 2, `opus`.

## Effort

The scoring model answers another question: how much work the task takes once the
judgment is settled, as a work level from 0 to 2. The level rests on the middle
and moves to an end only when the model gives that end more than a fitted factor
times the middle's probability, as
[the table of the pick rule](docs/model-choice.md#the-pick-rule) gives it. The
factors are fitted to Jev, and the other providers use them unfitted. The effort ladder then gives
the effort for the model and the work level:

| work level | haiku | sonnet | opus |
| --- | --- | --- | --- |
| 0, a short task | medium | low | low |
| 1, an ordinary task | high | medium | medium |
| 2, a long or delicate task | xhigh | high | high |

The plugin never sets Haiku below `medium`, because Anthropic measured early
stops at `low`. `max` is never set. A call that names an effort gets a model
and keeps its effort. A call that names a model passes through, so it keeps
both. A subagent that Claude resumes with `SendMessage` keeps its routed
effort. The plugin keeps in memory the efforts of the 1024 routed subagents it
used most recently, so a reload of the plugin or a restart of Claude Code forgets
them. A [changed setting](#change-the-settings) is such a reload.
`CLAUDE_CODE_EFFORT_LEVEL` outranks either, and under `core`
`CLAUDE_CODE_SUBAGENT_EFFORT` outranks the routed effort, as
[the precedence rules](#precedence) say. Claude Code reads the per-invocation effort
from v2.1.292. Under the `extended` scope the effort ladder also replaces an effort
that an agent definition or `CLAUDE_CODE_SUBAGENT_EFFORT` sets, as
[the scope cases](#which-calls-are-routed) say.

## Which calls are routed

The `scope` setting decides which Agent calls the plugin routes. Under each scope, a call that
sets a `model` or a `name`, a fork, and a call your permission rules deny pass through with no routing line.

Under `core`, the default, the plugin routes a call to one of the built-in agents
`general-purpose`, `claude`, `Explore` and `Plan`, as Claude Code ships them. A
call with no `subagent_type` counts as `general-purpose`. Every other call
passes through untouched:

- A fork inherits its parent's model.
- `statusline-setup` and `claude-code-guide` have a model of their own.
- A user, project or plugin agent keeps its own choices. That holds for one
  that takes the name of a built-in too: the plugin routes a name only while the
  latest offer for it comes from Claude Code itself.
- A name Claude Code has not offered yet passes through.
- A call that sets a `model` or a `name` keeps what it set.

Under `extended`, the plugin routes every Agent call that passes no `model` and
no `name`, except a fork. That covers plugin, user and project agents, and
built-ins with a model of their own, such as `statusline-setup` and
`claude-code-guide`. The decision never depends on which agents Claude Code
has offered.

Claude Code does not expose the model or the effort an agent definition sets.
So under `extended`, a routed call's model and effort replace the ones the
definition sets, and the effort replaces the one of
`CLAUDE_CODE_SUBAGENT_EFFORT` too. A plugin agent that pins a strong model can therefore run on
a smaller model. A caller's own `effort` is kept, as under `core`. Keep `core`
for agents whose model or effort you chose on purpose.

Under each scope, agents that a workflow script starts, teammates, resumed
agents, and agents that another plugin starts with its own `$.agent.spawn`
pass through. The plugin routes only a spawn that the Agent tool makes.

## The brief text

The plugin adds one fixed text on how to write a subagent brief to the end of the
description of the `Agent` tool, after a blank line. Claude Code gives a mod
the description of a tool through the `tool.describe` hook, and the model reads
that description with the tool, in the main session and in a subagent that
has the `Agent` tool. You do nothing. [What the text says and
why](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-brief-text)
is written in one place for all four plugins.

## The routing line

For a lookup the plugin shows:

```text
model-router L0 haiku · medium · p=0.91/0.62 · typesafe jev-1.14.0 · 812/9 tok
```

A routed line reads `L<level> <model> · <effort or kept label> · p=<tier>/<work>`.
The probabilities belong to the chosen tier level and the chosen work level.
[The routing line](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-routing-line)
says what the tail holds and how a fallback ends the line. A kept caller effort shows as
`caller effort`, and one that `CLAUDE_CODE_EFFORT_LEVEL` or, under `core`,
`CLAUDE_CODE_SUBAGENT_EFFORT` keeps shows as `env effort`, in place of the
effort. The pick is logged as the call starts, and a call that
Claude Code then refuses adds a second line, `denied`.

### Troubleshooting

- No routing line appears: the plugin is disabled, the call passed through, or
  your permission rules deny the Agent call. Forks, named agents and calls
  that name a model pass through under each scope. Under `core`, agents other
  than the four built-ins pass through too. Run `/model-router:scope` to see
  the scope, and [the cases of each scope](#which-calls-are-routed) list them. Enable the plugin in `/plugin`.
- A call the scope covers shows `skipped, <cause>` and runs unchanged. The causes are:
  - `key unset`: no path the `gateway` setting allows has a key. [Keys](#keys)
    says where the plugin looks. Set one as [Set up](#set-up) says for your app,
    then run `/reload-plugins`. In the desktop app a saved key can read back as
    empty after a restart. [The workaround for the desktop app](#keys-in-the-desktop-app)
    is under Keys.
  - `models not valid: run setup`: the `models` setting holds a value that is
    not valid. The config tool names the failing entry. Write a valid text, as
    [The scoring model of each provider](#the-scoring-model-of-each-provider)
    says.
  - `no US-only address for <provider>: run setup`: `gateway` is `direct-us`
    and `provider` is `google` or `perplexity`, which have no US-only host.
    [A provider with no US-only host](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#a-provider-with-no-us-only-host)
    says what to set.
  - `HTTP <status>`, `network error`, `bad reply` or `failed`: the attempt gave
    no score. [A failed attempt](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#a-failed-attempt) explains
    each. [The fallback rule of the line](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-routing-line)
    says how the line names two of them. An organization fetch
    policy that refuses a host the plugin asks shows as `network error` too.
    [The hosts the plugin asks](#what-leaves-the-machine) are listed there.
  - `timeout`: a first attempt got no answer in 5 s, or the call got no
    decision in the 10 s limit. Check the network and try again.
  - `cancelled`: Claude Code abandoned the call before the answer came, for
    example because you interrupted it.
- A subagent ran on a model you did not expect: the plugin did not route the
  call, or `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` forced a model. Under
  `extended`, the plugin replaced the model its agent definition sets. Pass
  `model` in the Agent call to choose one, unless the force is on.
- A subagent thinks harder or less than you expect: [the effort ladder](#effort)
  set it, or `CLAUDE_CODE_EFFORT_LEVEL` or, under `core`,
  `CLAUDE_CODE_SUBAGENT_EFFORT` did. Name `effort`
  in the Agent call to keep your own. Under `extended`, the effort ladder replaces
  the effort that an agent definition or `CLAUDE_CODE_SUBAGENT_EFFORT` sets.
- A subagent ran on a substituted model at the plugin's effort: your
  organization's `availableModels` replaced the pick. The effort stayed with
  the call. Name `effort` in the Agent call.
- A kind of task lands on the wrong level: add a labelled brief to
  `calibration.jsonl` at the repository root and reword a tier text in
  `src/core/parts/tier.ts`. Then run the calibration script.

## Limits

One fixed 10 s limit covers the whole call, retries and the second attempt
included. A call that runs past it runs unchanged.
[The routing limit and billing](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-routing-limit-and-billing) says what a
request in flight can cost.

## Update

Claude Code turns auto-update off by default for a
third-party marketplace like this one. To turn it on, choose
**Enable auto-update** for the marketplace on the **Marketplaces** tab of
`/plugin`. To update by hand, run these lines in a shell:

```sh
claude plugin marketplace update model-router
claude plugin update model-router@model-router
```

Then run `/reload-plugins` in each open session, or start a new one.

## Turn it off

To turn routing off, disable the plugin in `/plugin`. The
plugin sends nothing while it is disabled. To remove it, run this line in a
shell:

```sh
claude plugin uninstall model-router@model-router
```

If you added a key variable of the Keys table to the `env` block of
`~/.claude/settings.json`, delete that line too.

Removing the key of every path the `gateway` setting allows also stops
routing, and every routed call then reports `key unset`.

## What leaves the machine

On each routed call the plugin sends an HTTPS POST through Claude Code's own
`$.http.fetch` to the first path of the `gateway` value that has a key:

- The direct path, the provider's own API: `api.typesafe.ai`, `api.openai.com`,
  `generativelanguage.googleapis.com` or `api.perplexity.ai`, with the key of
  the provider you chose.
- The gateway path, OpenRouter: `openrouter.ai`, with your OpenRouter key.
- The provider's US path, under `direct-us`: `api.us.typesafe.ai` for
  `typesafe` or `us.api.openai.com` for `openai`, with the key of the provider
  you chose.
- OpenRouter's US path, under `openrouter-us`: `us.openrouter.ai`, with your
  OpenRouter key.

[The US-only hosts](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-us-only-hosts)
says what each US-only host promises and who may use it.

[The request](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-request)
lists the address and the model of each path and the header that carries the
key.

A second attempt runs only under `auto` and `openrouter-first`, and only after the first fails, as below. Each key goes
only to the company that issued it. The body holds:

- the task text, condensed and redacted as below
- the role text: the built-in `general-purpose` and `claude` agents send a
  fixed text, and every other agent sends its description, masked and cut to
  500 characters.
  [The fixed role text](docs/model-choice.md#the-fixed-role-text)
  says why
- the caller's one-line description, masked like the task text
- the model of the endpoint and two scoring questions with their
  three texts each, which ship with the plugin

Two steps run on the task text before it leaves. Fenced code blocks become a
one-line size note, and token-shaped strings are masked, as
[The task text](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#the-task-text)
lists. A text over 12,000 characters keeps its start and its end, joined by a
marker that says the middle is omitted. Nothing else leaves the machine.

Under `extended`, the descriptions and task text of your user, project and
plugin agents leave too. [The `extended` scope](PRIVACY.md#the-extended-scope)
says what that can expose, and [the rest of the privacy policy](PRIVACY.md) lists what else the
plugin reads, stores and passes on.

[Retries and the second attempt](https://github.com/Akurganow/model-router/blob/main/docs/providers.md#retries-and-the-second-attempt)
gives the requests of each attempt.

The request is sent when the subagent spawns, after Claude Code's permission
decision for the Agent call. A call that your rules or the auto-mode
classifier deny never spawns, so nothing is sent. Auto mode reviews the Agent
input as the model wrote it, and the plugin does not rewrite it afterwards. A
rule on the model the plugin picks applies after the request left. To read each
request as it left, start Claude Code with `--debug`. The plugin writes each
request body to the debug log, in numbered pieces when it is long. The key is never written.

Any failure, from a missing key to a timeout, leaves the call unchanged. The
routing line then says `skipped` and names the cause, as
[the troubleshooting steps](#troubleshooting) list them.

[The policy of this plugin](PRIVACY.md) states the same in policy form.

## Support

Questions and bug reports go to
https://github.com/Akurganow/model-router/issues. The privacy policy is
[PRIVACY.md beside this guide](PRIVACY.md).
