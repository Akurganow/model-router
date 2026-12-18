---
description: Read before you write or change a Markdown document, a README or a skill text.
paths:
  - "**/*.md"
globs:
  - "**/*.md"
---

# Rules for a Markdown document

- One copy of each text. Every other place links to it.
- A fact about one harness lives in that harness's plugin README. A fact
  about all four lives in the root README or in `docs/providers.md`.
- The root README links to a plugin README by its file, never by its folder.
- A plugin README links outside its own folder by absolute address. The npm
  README uses absolute addresses only.
- Each link has its own text. No two links on a page read the same.
- A harness fact goes into `docs/clients.md` as a plain statement. Its
  evidence goes onto the harness's evidence page of the wiki, in the form that
  [Adding evidence](https://github.com/Akurganow/model-router/wiki#adding-evidence)
  gives: a permalink at a pinned commit, a documentation page, or the harness
  version and date of a run.
- A document cites no run of this repository's CI, and no commit hash or
  release number of a harness, as proof. Such a line is stale after the next
  run or release, and a document lives long.
- A version that the code depends on stays, such as a CI pin or a minimum
  supported version. So does the version at which a harness changed its
  behaviour.
