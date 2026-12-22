---
name: model-router
description: >
  Use when choosing a model or effort for a subagent by hand, when a subagent
  reports BLOCKED, fails the check its brief names, or two fix rounds in a row
  make no progress, or when the user asks about routing subagents or saving on
  models.
---

# model-router

The plugin in this folder hooks the Agent tool call. For each call it routes, it
asks the scoring model of the `provider` setting, on the provider's own API
or through OpenRouter as the `gateway` setting allows, how much
judgment and work the task needs. It then sets the subagent's model and
effort. The model is `haiku`, the small slot, for lookup or transcription,
`sonnet`, the middle slot, for bounded judgment and `opus`, the large slot, for open judgment. One dim routing line per
routed call appears in the transcript. To turn routing off, disable the
plugin in `/plugin`.

The `scope` setting decides which Agent calls the plugin routes. A call that sets
a `model`, is a fork or has a `name` always passes through.

Under `core`, the default, the plugin routes `general-purpose`, `claude`,
`Explore` and `Plan`, as Claude Code ships them. A call with no
`subagent_type` counts as `general-purpose`. A user, project or plugin agent
keeps its own choices, even under a built-in name. Under `extended`, the plugin
routes every call with no `model`, no `name` and no fork. That adds plugin,
user and project agents, `statusline-setup` and `claude-code-guide`. Claude
Code does not expose the model or effort an agent definition sets. So under
`extended`, the routed model and effort replace them, and the routed effort
replaces `CLAUDE_CODE_SUBAGENT_EFFORT` too. Both scopes pass
through teammates, resumed agents, workflow agents and spawns from another
plugin.

## Escalation

Escalate when a subagent reports BLOCKED, fails the check its brief names,
or two fix rounds in a row make no progress.

- If the report shows skipped steps (a file not read, tests not run),
  re-dispatch in the same slot at higher effort.
- Otherwise re-dispatch one slot up with a new brief that states what
  failed.
- Level 0 goes one slot up on its first failure, skipped steps included.
- Above opus, re-dispatch opus at `high`, then at `xhigh`. Use fable only
  when the user opted in. Otherwise stop and report.

An escalated re-dispatch passes `model` and `effort` explicitly in the Agent
call. A call that names a model passes through. A call that names only an effort
gets a model and keeps its effort. `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` and
`CLAUDE_CODE_EFFORT_LEVEL` outrank the plugin, and under `core` so does
`CLAUDE_CODE_SUBAGENT_EFFORT`.
