---
description: Read before you write, change or delete a test.
paths:
  - "**/*.test.ts"
  - "**/__tests__/**"
  - "plugins/*/tests/**"
globs:
  - "**/*.test.ts"
  - "**/__tests__/**"
  - "plugins/*/tests/**"
---

# Rules for tests

- Write the failing test first.
- An expected value is a literal. Never build it with the function under
  test.
- Each call site of a shared predicate keeps its own edge rows: a blank
  string, a string of spaces and `null`. A table in the predicate's own test
  does not prove that a caller calls it.
- Before you delete a test as a repeat, name the test that still holds its
  fact, and check that a wrong implementation still fails.
- Write no test that a removed thing is absent. Such a test keeps the
  removed name in the code.
- Write no test of where a source file or a test file lies. What matters is
  that its import resolves. What the build writes and what a package ships
  stay tested.
