---
name: pull-request
description: Use before you push a branch, when you open or update a pull request, before you call a pull request ready to merge, and right after a merge into `main`. Not for a commit message alone.
---

# Pull request

Follow the steps of the stage you are at.
The bans of [Commits and pull requests](../../../AGENTS.md#commits-and-pull-requests) in `AGENTS.md` hold at every stage.

## Before you push

1. With nothing left uncommitted, because the checks read the files on disk and not the commit, run every command of [Build and check](../../../CONTRIBUTING.md#build-and-check), and its Hermes Python tests only when you touched that plugin.
2. Run `cog check --from-latest-tag`.

## Write the pull request text

1. Say what changed and why.
2. Give each verification as the claim, the command and a result of a few lines.
3. Leave out session history, script bodies and long output: nobody reads or runs a script in a description.

## Before you call the pull request ready to merge

1. Read every CI check on the head commit to its end, also one that no rule requires.
2. Read every review and every review thread, on earlier commits too.
3. Name what is still open: a failed check, an unread review, an open thread.

## After a merge into `main`

1. Find the workflow runs of the merge commit by its full hash: `gh run list --commit <hash>` matches nothing for a short one.
2. Read each run to its end. The release run starts when `ci` has ended, and its title in `gh run list --workflow release.yml` holds the full hash of the commit that `ci` tested.
3. Report a failed run at once.
