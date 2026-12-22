# Why the plugin chooses what it chooses

This page explains the plugin's three levels, its pick rule, its effort
ladder and its escalation rule. Each choice rests on an Anthropic source, named by
title in italics and listed with its address under [Sources](#sources).

See the effort ladder in [README](../README.md#effort).

## The axis

Anthropic sorts work by how clear the brief is and how much judgment it needs.
The plugin asks the scoring model the same question about each subagent's task:
the tier question, how much judgment the task needs.
*Introducing Claude Sonnet 5.5* puts Sonnet on well-scoped everyday tasks and
bug fixes, and finds Opus clearly stronger at complex, open-ended work.
*Building with Claude Sonnet 5.5* says Sonnet fits best when the task has a
clear spec and a way to check the result. *Introducing Claude Haiku 5.5* suits
Haiku to narrowly scoped tasks such as compaction, summarization and subagent
work.

## The three levels

The scoring model scores the task against the three tier texts in `TIER_TEXTS` in
`src/core/parts/tier.ts`:

<table>
<tr><th>Level</th><th>Model</th><th>Tier text</th></tr>
<tr><td>0</td><td><code>haiku</code></td><td>
Lookup or transcription: the brief names the exact files to read or string to
find, or holds the exact code, config or prose to write. It gives the
commands to run and the check that proves the work done. No choice is left.
</td></tr>
<tr><td>1</td><td><code>sonnet</code></td><td>
Bounded judgment: the brief fixes the goal, and whatever it leaves open is
routine. Check work against stated requirements, fix named defects, implement
from a given plan or spec, or answer a question from a few named files.
</td></tr>
<tr><td>2</td><td><code>opus</code></td><td>
Open judgment: the part the brief leaves open is hard to get right, or a wrong
choice there would be easy to miss. Make a design decision that other work
depends on, find a cause the symptom does not show, solve a problem with no
standard method, or judge risks and flaws that are easy to miss.
</td></tr>
</table>

Level 0 rests on *Manage costs effectively*, which tells Claude Code users to
set `model: haiku` for simple subagent tasks. *Prompting Claude Haiku 5.5*
adds that Haiku can report a code change as done without a check that
exercises it. So the level-0 tier text asks the brief for the check that proves the
work done.

Level 1 rests on the `opusplan` alias in *Model configuration*. That alias plans
with Opus and switches to Sonnet for code generation and implementation. The
workload table in *Building with Claude Sonnet 5.5* gives Sonnet bug fixes and
checks against requirements. Level 1 therefore holds named defects, stated
requirements and implementation from a given plan.

Level 2 rests on *Introducing Claude Sonnet 5.5*, which keeps complex,
open-ended work that needs sustained judgment on Opus. *Choosing the right
model* starts most workloads on Opus 5.5, and *Models overview* starts there
when unsure.

The two texts divide the work by the part the brief leaves open: routine in
level 1, and hard to get right or easy to get wrong unnoticed in level 2. That
division rests on no source. It was chosen by measurement on `jev-1.14.0`.
Against the earlier texts it sent fewer large tasks to the middle model and
fewer middle tasks to the large one, on the case set and on briefs written
afterwards.

## The pick rule

`fromMiddle`, in `src/core/parts/part.ts`, picks the level for the tier question and for the work question.
The scoring model returns a probability for each of the three levels. The plugin stays at the
middle level unless an end is more than a fixed factor times as likely as the
middle. When both ends pass, the likelier end wins. Equal ends stay at the
middle.

In Claude Code, level 1 sets `sonnet`, and
the effort ladder sets the effort. In
[OpenClaw](https://github.com/Akurganow/model-router/blob/main/plugins/model-router-openclaw/README.md#routing),
[Hermes](https://github.com/Akurganow/model-router/blob/main/plugins/model-router-hermes/README.md#routing) and
[omp](https://github.com/Akurganow/model-router/blob/main/plugins/model-router-omp/README.md#routing), level 1 runs on the middle
model where one is set, and keeps the model the harness would pick where none
is. The effort ladder sets the effort either way, unless the user set an effort. The
plugin suggests the small model only on clear evidence. For the tier question it suggests the
large model when level 2 has more than 0.71 of the middle's
probability, as [the upward factor of the tier question](#the-upward-factor-of-the-tier-question) explains.
Two yes/no answers can make level 2 likelier before that test, as
[the judgment and visible questions](#the-judgment-and-visible-questions)
explain. The
harnesses and routers surveyed in the
[findings record](https://github.com/Akurganow/model-router/issues/57#issuecomment-6626365731)
match this. Harnesses keep the user's model as the root, send side jobs down
and send review or planning up. No source found routes from a middle level
and picks the ends on demand, so the factors rest on measurement.

| question | down, to level 0 | up, to level 2 |
| --- | --- | --- |
| tier | 2^0.25 = 1.19 | 2^-0.5 = 0.71 |
| work | 2^0.5 = 1.41 | 2^0.5 = 1.41 |

`TIER_DOWN` and `TIER_UP` sit in `src/core/parts/tier.ts`. `WORK_DOWN` and
`WORK_UP` sit in `src/core/parts/work.ts`.

### How the factors were measured

`calibration.jsonl` holds 258 labelled cases. It grew from 21 cases. Each case
added later names its source, its license and the basis of its label. Labels
that the brief supports both ways carry `contested`. The last 60 are
[the cases without a work label](#the-cases-without-a-work-label). The numbers in
this section are for the 198 before them.

The factors were first fitted on an earlier state of the set, called the
fitting set below. It held 172 cases, with other labels for 18 of them and other tier texts for
levels 1 and 2. Two annotators had labelled its added cases blind, and a third
had settled their disagreements.

Since the first fit, three annotators who saw no tier text labelled every case
blind. 18 labels were decided anew, and 26 cases were added for kinds of brief
the set lacked, each with the label that most of the three gave it. The tier texts
of levels 1 and 2 were reworded, and the factors were kept. With the present
texts, factors and yes/no questions, a `scripts/calibrate.ts` run on
`jev-1.14.0` on 2026-12-11 gave 88% tier agreement, 174 of the 198 cases, and
88% work agreement, 175 cases. The bar of the script is 85%, which is 169
cases.

On 2026-12-17, 23 tier labels were raised, 7 from 0 to 1 and 16 from 1 to 2.
Each was a case that Jev put above its label, and a reading of the brief
found the label too low or in doubt. A label in doubt took the higher tier.
Every other number in this document was measured against the labels as they
stood before that date. The refit below and
[the measurements around the last 60 cases](#the-cases-without-a-work-label) were
made against the present labels. One `scripts/calibrate.ts --record` run on `jev-1.16.0` on 2026-12-19,
with the factors of the first fit, gave 95% tier agreement, 188 of the 198
cases, with 0 picks below the label and 10 above, and 89% work agreement, 176
cases, with 3 below and 19 above.

For the first fit, a `--record` run of `scripts/calibrate.ts` on `jev-1.14.0`
wrote the probabilities for the fitting set. `scripts/compare-rules.ts` then scored
each rule module in `scripts/rules/` offline, with 5-fold cross-validation.
Each rule fitted its parameters on the training folds only. The
[rule measurements](https://github.com/Akurganow/model-router/issues/57#issuecomment-6627372979)
and commit `f089899` record the run. "Under" means a pick below the label.
"Over" means a pick above it.

| rule | tier agreement | tier under / over | work agreement | work under / over |
| --- | --- | --- | --- | --- |
| old: near ties up, work prior `[0.5, 1, 0.5]` | 84% | 6% / 10% | 90% | 6% / 4% |
| new: stay at the middle | 88% | 6% / 5% | 90% | 4% / 6% |

On the fitting set, the factors of the first fit gave 89% tier agreement and
91% work agreement on the same run. That fit counted every miss alike.
Other rule families scored within one or two cases of the ratio rule on tier.
Absolute thresholds per end matched its accuracy with about three times the
doubt. Fitting to a quality-loss cap overfit, and held-out under-routing rose
to 7-8%. A cost matrix built on token prices alone under-routed 24% of tier
cases.

The refit of 2026-12-19 checked every factor on `jev-1.16.0`, on the
probabilities of the run above. An ad hoc grid search over 2^(k/4), with no
script in this repository, counted a pick below the label two and then three
times as costly as one above, so that border cases lean upward. Both weights
kept both tier factors and the upward work factor, and lowered the downward
work factor from 2.38 to 1.41. On the same answers, the new factor moved 4 work
picks from level 1 to level 0, each to its label: work agreement rose to 91%,
180 cases, with 3 below and 15 above. A 5-fold cross-validation of that factor
alone gave 179 or 180 held-out agreements. A fresh run with the new factor
gave 95% tier agreement, 188 cases, with 0 below and 10 above, and 90% work
agreement, 178 cases, with 3 below and 17 above. The two work counts differ by
Jev's own variance between runs.

### The cases without a work label

The last 60 cases are invented briefs, each in the shape of one real subagent
brief that the set does not hold. Five of them share one hand-over form, and two
of these differ in little but the topic. Two annotators labelled their tier
blind, from the role, the description and the text alone. The 11 briefs on which
they differ take the higher level. Every annotator in this section was a run of
the same model, so the votes are not independent.

Two runs of `scripts/calibrate.ts` on `jev-1.16.0` on 2026-12-22 gave 91% and 92%
tier agreement, 236 and 237 of the 258 cases, with 4 and 3 picks below the label
and 18 above in each. On the 60 alone, 49 agree in each run, which is 82%. Jev
gave an invented brief the tier level of its real one in 54 and 52 of the 60
pairs, and the same work level in 57 in each run.

The 60 carry no work label, because votes on it did not repeat. Three annotators
had labelled the work of the real briefs blind, by the least effort at which a
capable agent still finishes the task without skipping a check or stopping early.
Where they differed, the highest vote counted. Two further rounds, each with three
new annotators, used the same rule on the invented briefs. The first put 11 at
level 1 whose real brief has level 2. The second mixed in 30 older cases as a
control. Only 23 of these got their present label, below the limit of 24 set
before the votes, so that round was not counted.

On 2026-12-21, four variants of the work question were tried on the 60 real briefs
and the first 198 cases, in two passes. The limits held for each pass. On the real
briefs, at least 54 agree and at most 1 pick is below its label. On the 198, at
most 2 fewer agree than with the present question, and at most 3 picks are below.
Each cell gives, for both passes, the agreements and the picks below / above.

| question | 60 real briefs | first 198 cases |
| --- | --- | --- |
| present | 50, 0 / 10 and 50, 0 / 10 | 178, 3 / 17 and 179, 2 / 17 |
| question text that counts no standing rules, limits or report format as steps | 52, 0 / 8 and 51, 0 / 9 | 179, 6 / 13 and 181, 7 / 10 |
| level texts that put edits and commands given word for word at level 0 or 1 | 52, 0 / 8 and 51, 1 / 8 | 174, 19 / 5 and 174, 18 / 6 |
| both changes | 55, 3 / 2 and 55, 3 / 2 | 176, 18 / 4 and 178, 17 / 3 |
| three yes/no questions in place of the score | 48, 0 / 12 and 48, 0 / 12 | 60, 0 / 138 and 60, 0 / 138 |

None met them, so the question stays as it is. Its every miss on the real briefs
is above the label, which costs usage. The first three variants trade that for
picks below, which can make a task fail.

### The trade-off

The old rule for the tier question moved a near tie up, to the larger model. That sent 17 of
the 172 cases of the fitting set to a larger model than their label. The new
rule halves over-routing from 10% to 5% and leaves under-routing at 6%. A pick
too low can fail and pay for a second attempt, so the 6% matters. It did not
grow.

For work, the old prior was the same rule with a factor of 2 on both ends.
The first fit moved the downward factor to 2.38 and the upward factor to 1.41.
Under-routing fell from 6% to 4%, over-routing rose from 4% to 6%, and
agreement stayed at 90%. The refit lowered the downward factor to 1.41. On the
present labels, work over-routing falls from 10% to 8%, and under-routing stays
at 2%.

The factors depend on the model that scored the run. Measure again before the
pinned model changes.

### The upward factor of the tier question

The first fit set this factor to 1.41. The calibration set labels
cases, not the briefs that agents write, so a second measurement on
`jev-1.14.0` in December 2026 checked the factor on real subagent briefs from
Claude Code sessions. Two annotators who saw no tier text sorted each brief
by what it asks for: open (research, a bug hunt, a review), lookup (a named
document, a named API, a tool search) or other. The factor was then lowered
from 1.41 to 0.71, which was chosen on two sets of briefs and confirmed on a
third set that Jev had not scored before the choice.

Briefs that the tier question sends to the large model, by factor:

| set | 1.41 | 0.71 |
| --- | --- | --- |
| open, first two sets (70 briefs) | 19 | 34 |
| open, third set (421 briefs) | 120 | 199 |
| lookup (57 briefs, 6 runs) | 0 | 1, the same brief in each run |
| other, first two sets (40 briefs) | 0 | 1 |
| other, third set (212 briefs) | 10 | 20 |

Below 0.59, lookup briefs start to move up: 3 of 57 at 0.55 and 5 at 0.50.
On the first 198 calibration cases, 0.71 gave 176 tier agreements, 1 pick too low
and 21 too high, where 1.41 gave 171, 9 and 18. The share of all measured
briefs sent to the large model went from 19% to 32%.

The same measurement tried new tier texts and a new brief text. A gain that one set of briefs showed was not repeated on another, and
neither change shipped.

### The judgment and visible questions

The request asks two yes/no questions beside the tier and work questions.
Their answers can raise the tier level. `src/core/parts/tier.ts` holds them:

- `judgment`: "Does `task` ask the agent for its own judgment?" Yes means that
  the agent must judge the quality of something, decide between options, name
  a cause or draw a conclusion. No means that the agent reports what a source
  says or carries out instructions it was given.
- `visible`: "Could the caller see that the result of `task` is wrong without
  redoing the work?" Yes means that a failed test, an error, a missing file or
  a quick look at a named source shows the mistake. No means that the caller
  would have to do the work again to learn that the result is wrong.

Each answer is the probability of yes. Let `j` be the `judgment` answer and
`s` the `visible` answer, each clamped to the range from 0.01 to 0.99, so that
no odds become zero or infinite. The plugin multiplies the tier question's level-2
probability by a boost:

```text
boost = max(1, (j / (1 - j)) ^ 1.5 * ((1 - s) / s) ^ 3 / 4)
```

[The pick rule](#the-pick-rule) then picks the tier level, with its
factors, from the level-0 and level-1 probabilities and the boosted level-2
probability. A task that asks for judgment, and whose wrong result the caller
would not see, gets a boost above 1. The boost is never below 1, so the two
answers can raise the tier level and never lower it. `JUDGMENT_POWER`,
`VISIBLE_POWER` and `BOOST_DIVISOR` hold 1.5, 3 and 4. The work question and
the effort do not use the two answers, and the routing line shows no number
for them.

The measurement of 2026-12-11 took every answer from `jev-1.14.0`. It used
927 briefs: 813 real subagent briefs that independent labellers sorted by
kind, and 114 written lookup briefs. The briefs that should go up were 510
that ask for a review, a bug hunt or research, and 47 that ask for a design or
for writing with no plan. The briefs that should not were 178 that implement
from a plan or fix a named defect, 21 mechanical ones, 57 real lookups and the
114 written lookups. The three constants were chosen on one half of the
briefs. On the other half, 468 briefs, these are the counts at level 2 before
and after the two questions, both with the upward factor 0.71:

| briefs | before | after |
| --- | --- | --- |
| should go up, 274 | 143 | 203 |
| should not, 194 | 3 | 4 |
| of them lookups, 92 | 2 | 2 |

A second, independent pass of the same briefs gave 198, 4 and 2 after.

Over all 927 briefs, the counts at level 2 moved as follows:

| kind | before | after |
| --- | --- | --- |
| review, bug hunt or research, of 510 | 255 | 378 |
| review, of 405 | 209 | 328 |
| research, of 86 | 34 | 37 |
| bug hunt, of 19 | 12 | 13 |
| design or writing, of 47 | 21 | 22 |
| implementation, of 178 | 2 | 5 |
| mechanical, of 21 | 0 | 0 |
| real lookup, of 57 | 1 | 1 |
| written lookup, of 114 | 1 | 1 |

The share of the real briefs sent to level 2 rose from 34% to 50%. Some pairs
rewrote one brief into an easier or a harder task. On those pairs the level
moved the expected way as often as before. On 45 pairs where only the wording
changed, the level did not move.

The rule helps reviews most. It does little for research and design tasks,
as the table shows. Six other candidate questions were measured and dropped.
Two followed how the brief was written and not the task. Four added nothing to
the tier answer.

On the first 198 calibration cases, the run on `jev-1.14.0` of 2026-12-11 that
[How the factors were measured](#how-the-factors-were-measured) cites gave
no tier pick too low and 24 too high. An offline count of the rule on recorded
answers gave the same 174 agreements, 0 too low and 24 too high.

## The fixed role text

The scoring model reads a role text with the task: the agent's description, or one fixed text. Claude Code's `general-purpose` and
`claude` agents and omp's bundled `task` agent send one fixed role text instead of
their harness's description. The text is `FIXED_ROLE` in `src/core/brief/brief.ts`.

Under Claude Code's `extended` scope, a `general-purpose` or `claude` agent you
define sends its own description, as
[What the plugin sends](../PRIVACY.md#what-the-plugin-sends) says. In omp, only
the bundled `task` agent sends the fixed text. A `task` agent you define sends
its description.

OpenClaw has no built-in general agent.
[The spawn of the requesting agent itself](https://github.com/Akurganow/model-router/blob/main/plugins/model-router-openclaw/README.md#the-spawn-of-the-requesting-agent-itself)
sends that agent's description when one is set, and the fixed text otherwise.
This departs from the fixed-text rule of the other harnesses. This was not
measured.

Hermes Agent sends the same fixed text for every task. Hermes passes a
delegation backend only the goal, the context and the index of a task, so the
plugin has no description to send.

The harnesses word their descriptions differently, and a release can reword
them again. A reworded role text moves Jev's picks. `Explore`, `Plan` and omp's other
agents keep their harness descriptions, so a harness rewording can still shift
their picks. This was not measured. The fixed text keeps the Claude Code, omp and
Hermes plugins on the input the calibration used. In `calibration.jsonl` every
`general-purpose` case carries it exactly, except the 7 from sst/opencode's
general agent, as their `source` field shows.

The measurement ran on 2026-11-05 with `jev-1.14.0`, on the fitting set of
[How the factors were measured](#how-the-factors-were-measured). It used the
122 of its 172 cases whose role text starts with "General-purpose agent",
with the same briefs and only the role text swapped. The case that carries omp's `task` description
is not among them. Two full runs of all 172 cases differed in 2 of 172
tier picks.

| Role text variant | Agreement with labels, of 122 | Tier under-routing, of 122 |
| --- | --- | --- |
| Calibrated `general-purpose` text | 112 | 9 |
| The same text, repeat run | 113 | 8 |
| omp's `task` description | 106 | 15 |
| `claude` description | 106 | 15 |
| No role text | 104 | 16 |

Refitting the factors with 5-fold cross-validation (`scripts/rules/ratio-agree.ts`)
on all 172 cases of the run with omp's `task` description gave 80% tier agreement, against 83% for the
current factors. Per-harness weights do not fix the shift. Fixing the input does.

## The work question and the arch

The scoring model answers another question in the same request: how much work the task
takes once the judgment is settled. It scores the three `WORK_TEXTS` texts
in `src/core/parts/work.ts`:

- **0.** A short task: one or two mechanical steps in one place, nothing to
  diagnose, and the given command is the whole check.
- **1.** An ordinary task: reading or diagnosing code, a few steps or files,
  and a result to verify.
- **2.** A long or delicate task: many steps or files, hidden edge cases, or a
  wrong result that would look right.

The work level follows [the pick rule](#the-pick-rule). An end wins
only when Jev gives it more than the factor in
[the table of factors](#the-pick-rule) times the middle's probability.

Staying at level 1 suits the work question, because level 1 maps to `medium` on Sonnet and
Opus. *Model configuration* gives `medium` as Claude Code's default effort for
Opus 5.5, Sonnet 5.5 and Haiku 5.5. The plugin leaves that default only on
clear evidence.

Haiku's row starts at `medium` and ends at `xhigh`. *Prompting Claude Haiku
5.5* warns that at `low`, in long agent prompts, Haiku is more likely to skip
a check or stop early. *Pricing* puts Haiku, Sonnet, Opus and Fable at
1 : 20 : 40 : 100 per token. Extra thinking on Haiku costs little next to a
Sonnet attempt.

`max` is never set. Sonnet and Opus stop at `high`, because *Optimizing for
cost and intelligence* measured Opus 5.5 at `xhigh` only 1.4 points above
`high`. That step cost 2.5 times as much.

The plugin sets the subagent's model at `agent.spawn` and its effort on the
subagent's requests, so the subagent starts with both. A call that names an
effort gets a model and keeps its effort. A call that names a model passes
through.

Claude Code resolves a subagent's model from the call's `model` first, then
the agent definition, then `CLAUDE_CODE_SUBAGENT_MODEL`. A model that a mod
sets at `agent.spawn` replaces the call's `model`. The routed model therefore
outranks the variable. `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` and
`CLAUDE_CODE_EFFORT_LEVEL` outrank the plugin. While the effort variable is
set, the plugin leaves the effort alone.

`CLAUDE_CODE_SUBAGENT_EFFORT` and OpenClaw's
`agents.defaults.subagents.thinking` are the user's effort for all subagents.
Under `core` it stops the routed effort. Under `extended` the routed effort
replaces it. [Precedence](../README.md#precedence) and
[Efforts the plugin keeps](https://github.com/Akurganow/model-router/blob/main/plugins/model-router-openclaw/README.md#efforts-the-plugin-keeps)
give the rules of each harness.

## Escalation

`SKILL.md` gives the rule:

> Escalate when a subagent reports BLOCKED, fails the check its brief names,
> or two fix rounds in a row make no progress.
>
> - If the report shows skipped steps (a file not read, tests not run),
>   re-dispatch in the same slot at higher effort.
> - Otherwise re-dispatch one slot up with a new brief that states what
>   failed.
> - Level 0 goes one slot up on its first failure, skipped steps included.
> - Above opus, re-dispatch opus at `high`, then at `xhigh`. Use fable only
>   when the user opted in. Otherwise stop and report.

Each part has a source:

- *Claude Code effort level and model selection* separates two failures.
  Claude either did not try hard enough or did not know enough. Skipped steps
  call for more effort, and a wrong approach calls for a larger model.
- *Best practices for Claude Code* says to clear the context after two failed
  corrections and write a better prompt. A re-dispatch starts a fresh context,
  and its new brief states what failed.
- *Orchestrate subagents at scale with dynamic workflows* stops its example
  fix loop when two rounds in a row make no progress.
- *Optimizing for cost and intelligence* measured Haiku 5.5 and Sonnet 5.5
  executors. They called an Opus 5.5 advisor on none of 198 GPQA questions. A
  subagent seldom reports that it is stuck, so a failed check counts as well.
- A level-0 failure means the brief left a choice, and that is level-1 work. So
  level 0 does not retry on the same model.
- *Models overview* moves to Fable 5.1 only when Opus 5.5 at higher effort
  still falls short.
- *Model configuration* says Claude Code bills Fable requests to usage credits
  without asking in `-p` mode and in the SDK. An automatic step to Fable could
  spend money unseen, so Fable needs the user's opt-in.

## Known limits

- Platform aliases point at older models. On Amazon Bedrock, Google Cloud's
  Agent Platform and Microsoft Foundry, *Model configuration* maps `sonnet` to
  Sonnet 4.5 and `haiku` to Haiku 4.5. Foundry maps `opus` to Opus 4.6 as
  well. On these platforms the smaller models save less and run an older generation.
- *Pricing* bills a Haiku 5.5 request at $0.50 / $2.50 per million tokens once
  its prompt passes 100,000 tokens. That is five times the base rate. A level-0
  subagent that reads many files can cross that line.
- On level-1 tasks, Sonnet 5.5 at `medium` might cost more per solved task than
  Opus 5.5 at `low`. *Optimizing for cost and intelligence* measured Opus 5.5
  at `low` solving 87.4% of a SWE-bench Pro subset for $0.12 per solved task.
  Sonnet 5 at its default solved 77.4% for $0.84. Sonnet 5.5 is not in that
  table, and level-1 tasks are smaller than SWE-bench Pro. The question stays
  open.

## Sources

Titles are the live page titles on 2026-10-10, without the site name. Undated
pages were read on 2026-10-10.

### Claude Platform documentation

- **Models overview** —
  <https://platform.claude.com/docs/en/about-claude/models/overview> —
  undated, read 2026-10-10. The 5.x lineup and its shared specs. The advice
  to start with Opus 5.5 and move to Fable 5.1 when Opus falls short.
- **Choosing the right model** —
  <https://platform.claude.com/docs/en/about-claude/models/choosing-a-model>
  — undated, read 2026-10-10. Two selection strategies, the task-to-model
  matrix, effort as the first lever and the API's default efforts.
- **Optimizing for cost and intelligence** —
  <https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence>
  — undated, read 2026-10-10. Cost per solved task on SWE-bench Pro, the
  Opus 5.5 effort curve and re-running failures. The advisor and
  orchestrator measurements, and the evaluation method.
- **Pricing** —
  <https://platform.claude.com/docs/en/about-claude/pricing> —
  undated, read 2026-10-10. Prices of all models, the Haiku 5.5 rate above
  100k tokens, cache prices, and the prices of Haiku 4.5 and Sonnet 4.5.
- **Effort** —
  <https://platform.claude.com/docs/en/build-with-claude/effort> —
  undated, read 2026-10-10. `low` for simple subagent tasks, the starting
  effort of Sonnet 5.5 for agentic coding, and the risks of `low` on Haiku.
- **What's new in Claude Haiku 5.5** —
  <https://platform.claude.com/docs/en/models/haiku-5-5/whats-new-haiku-5-5>
  — undated, read 2026-10-10. What Haiku 5.5 is for: classification,
  routing, extraction and subagent tasks.
- **Prompting Claude Haiku 5.5** —
  <https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5>
  — undated, read 2026-10-10. Haiku's two failures, "done" without a check
  and early stops, and the prompt text against them. The cost of moving
  from `low` to `medium`.
- **Prompting Claude Opus 5** —
  <https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5>
  — undated, read 2026-10-10. The cost of delegating small tasks, and the
  review accuracy of Opus at reduced effort.
- **Advisor tool** —
  <https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool>
  — undated, read 2026-10-10. An executor rarely calls the advisor, most of
  all on coding tasks.
- **Multiagent orchestration** —
  <https://platform.claude.com/docs/en/managed-agents/multiagent-orchestration>
  — undated, read 2026-10-10. A sample configuration with a lead Opus 5.5
  and a reviewer, a test writer and a researcher on Haiku 5.5.

### Claude Code documentation

- **Model configuration** —
  <https://code.claude.com/docs/en/model-config> —
  undated, read 2026-10-10. Aliases and what they resolve to per provider,
  and Opus 5.5 as the default since v2.1.280. The "Work with Fable" section
  and Fable billing, `opusplan`, and effort defaults and calibration.
- **Create custom subagents** —
  <https://code.claude.com/docs/en/sub-agents> —
  undated, read 2026-10-10. The order that picks a subagent's model.
  `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`, `availableModels`, the built-in agents'
  models, and the `effort` field and parameter.
- **Manage costs effectively** —
  <https://code.claude.com/docs/en/costs> —
  undated, read 2026-10-10. Sonnet for most coding, Opus for architecture,
  and `model: haiku` for simple subagents.
- **Best practices for Claude Code** —
  <https://code.claude.com/docs/en/best-practices> —
  undated, read 2026-10-10. The old address
  <https://www.anthropic.com/engineering/claude-code-best-practices>
  redirects here. The `security-reviewer` example on Opus, and the limit of
  two failed corrections.
- **Escalate hard decisions with the advisor tool** —
  <https://code.claude.com/docs/en/advisor> —
  undated, read 2026-10-10. The advisor for a repeating error, and
  subagents that inherit the advisor.
- **Orchestrate subagents at scale with dynamic workflows** —
  <https://code.claude.com/docs/en/workflows> —
  undated, read 2026-10-10. A fix loop that stops after two rounds in a row
  without progress.
- **Claude Code changelog** —
  <https://code.claude.com/docs/en/changelog> —
  entries from 2025-10-15 to 2026-07-01 used. Explore on Haiku from v2.0.17
  and on the session's model from v2.1.198. Claude picks a subagent's model
  from v2.0.28, and the `Agent(model:opus)` rule arrived in v2.1.178.
- **Mods reference** —
  <https://code.claude.com/docs/en/plugins/mods/reference> —
  undated, read 2026-10-10. The `tool.call` hook and how a hook rewrites an
  event. The plugin now sets the model at `agent.spawn`.

### Model launch posts

- **Introducing Claude Haiku 5.5** —
  <https://www.anthropic.com/claude-haiku-5-5> —
  2026-10-07. Haiku as a subagent under Opus and Sonnet, and narrow tasks.
  Terminal-Bench 4.0 at 39.2% against 70.6% for Sonnet 5.5.
- **Introducing Claude Sonnet 5.5** —
  <https://www.anthropic.com/claude-sonnet-5-5> —
  2026-09-28. The line between Sonnet and Opus: well-scoped tasks against
  open-ended ones. Sonnet 5.5 benchmarks against Opus 5.5, and cost per task
  against Sonnet 5.
- **Introducing Claude Opus 5.5** —
  <https://www.anthropic.com/claude-opus-5-5> —
  2026-09-22. Opus 5.5 matches Fable 5.1 on most tasks and costs 40% less
  than Opus 5. Its strength in migrations and audits.
- **Introducing Claude Fable 5.1 and Claude Mythos 5.1** —
  <https://www.anthropic.com/claude-fable-and-mythos-5-1> —
  September 2026, the model shipped 2026-09-01. Where Fable 5.1 fits, and a
  typical workload 25% cheaper than on Fable 5.

### Articles and blogs

- **Claude Code effort level and model selection** (Lydia Hallie) —
  <https://claude.com/resources/articles/claude-model-and-effort-level-in-claude-code>
  — 2026-07-07. The address
  <https://claude.com/blog/claude-model-and-effort-level-in-claude-code>
  redirects here. The smaller-or-larger model heuristic, the
  knowledge-or-effort diagnosis and the rule for stepping back down.
- **Building with Claude Sonnet 5.5** (Addy Osmani) —
  <https://claude.dev/blog/building-with-claude-sonnet-5-5/> —
  2026-09-28. The Sonnet and Opus workload table, and the test of a clear
  spec with a way to check. Opus as the default of Claude Code.
- **Using Claude Code: Spending your effort** —
  <https://claude.dev/blog/spending-your-effort/> —
  undated, read 2026-10-10. Terminal-Bench 3.0 data: more effort cuts missed
  edge cases but does not fix a wrong approach.
- **The advisor strategy: Give Sonnet an intelligence boost with Opus** —
  <https://claude.com/blog/the-advisor-strategy> —
  2026-04-09. Sonnet and Haiku with an Opus advisor, measured on 4.x models.
- **When to use multi-agent systems (and when not to)** —
  <https://claude.com/blog/building-multi-agent-systems-when-and-how-to-use-them>
  — 2026-01-23. Verifier subagents that declare success after one or two
  tests.
- **How we built our multi-agent research system** —
  <https://www.anthropic.com/engineering/multi-agent-research-system> —
  2025-06-13. A lead Opus 4 with Sonnet 4 subagents and explicit scaling
  rules in the prompts. Evaluation started with about 20 queries.
- **Building Effective AI Agents** —
  <https://www.anthropic.com/engineering/building-effective-agents> —
  2024-12-19. The live text names Haiku 4.5 and Sonnet 4.5, released after
  that date. Routing easy queries to a small model works only when the
  classification is accurate.

### Learning

- **Choosing the right Claude model: Haiku, Sonnet, Opus, or Fable**
  (Claude Academy) —
  <https://academy.claude.com/tutorials/choosing-the-right-claude-model> —
  undated, read 2026-10-10. The Haiku, Sonnet, Opus, Fable ladder, and the
  next model when the one before it fails.
