---
name: pull-request
description: Use before you push a branch, when you open or update a pull request, before you call a pull request ready to merge, and right after a merge into `main`. Not for a commit message alone.
---

# Pull request

Follow the steps of the stage you are at.
The bans of [Commits and pull requests](../../../AGENTS.md#commits-and-pull-requests) in `AGENTS.md` hold at every stage.

## Before you push

1. Run every command of [Build and check](../../../CONTRIBUTING.md#build-and-check).
2. Run the Hermes Python tests too when you touched that plugin.
3. Run `node scripts/scan-owner-setup.ts`.
4. Run `cog check --from-latest-tag`.

## Write the pull request text

5. Say what changed and why.
6. Give the verification commands with their results.
7. State a proof as the claim, the command and a result of a few lines.
8. Leave out session history, script bodies and long output: nobody reads or runs a script in a description.

## Before you call the pull request ready to merge

9. Read every check on the head commit to its end, also a check that no rule requires.
10. Read every review and every review thread, on earlier commits too.
11. Name what is still open: a failed check, an unread review, an open thread.

## After a merge into `main`

12. Find the workflow runs of the merge commit by its full hash: `gh run list --commit <hash>` matches nothing for a short one.
13. Read each run to its end, the release run among them.
14. Report a failed run at once.
