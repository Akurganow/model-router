---
description: Read before you write or change a Markdown document, a README or a skill text.
paths:
  - "**/*.md"
globs:
  - "**/*.md"
---

# Rules for a Markdown document

- One copy of each text. Every other place links to it.
- What a plugin does in one harness lives in that harness's plugin README.
  What all four plugins do lives in the root README or in
  `docs/providers.md`.
- The root README links to a plugin README by its file, never by its folder.
- A plugin README links outside its own folder by absolute address. The npm
  README uses absolute addresses only.
- Each link has its own text. No two links on a page read the same.
- What a harness itself does is a harness fact. It goes into
  `docs/harnesses.md` as a plain statement. Its evidence goes onto the
  harness's evidence page of the wiki, in the form that
  [Adding evidence](https://github.com/Akurganow/model-router/wiki#adding-evidence)
  gives.
- A document describes where a plugin runs, not where a contributor works.
  How a contributor's tool loads the rule files and skills of this
  repository is no harness fact, and no document records it.
- A document cites no run of this repository's CI, and no commit hash or
  version number of a harness, as proof. Such a line is stale after the next
  run or release, and a document lives long.
- A version that the code depends on stays, such as a CI pin or a minimum
  supported version. So does the version at which a harness changed its
  behaviour.
