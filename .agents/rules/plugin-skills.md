---
description: Read before you write or change a skill that ships with a plugin.
paths:
  - "plugins/*/skills/**"
  - "plugins/*/openclaw-skills/**"
  - "plugins/*/SKILL.md"
globs:
  - "plugins/*/skills/**"
  - "plugins/*/openclaw-skills/**"
  - "plugins/*/SKILL.md"
---

# Rules for a skill that ships with a plugin

- A shipped skill is the agent's text, and a README is a person's. No step
  sends the agent to a README. The skill holds the facts it needs: the rule
  "One copy of each text" of
  [the rules for a Markdown document](documents.md) does not cover them.
- The skill states the goal and what only the plugin knows. It does not
  retell what the harness's own agent knows, such as where the harness keeps
  its config or what its question tool is called.
- The agent does every step it can. The user chooses, and does only what
  needs the user's own hands, such as storing a key.
