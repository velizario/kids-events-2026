# CLAUDE.md

<!-- Managed by AIDD: /aidd:update replaces this file. Put repo-specific instructions in AGENTS.md. -->

@AGENTS.md
@constitution.md

## Claude Code specifics

This repo uses **AIDD**. **OpenSpec** owns every decision and everything we keep: specs, design, tasks. **Superpowers** owns the working method inside a step. **AIDD** owns the moves between steps, where a person approves. These rules are binding and take precedence over any skill's own instructions, including Superpowers' and OpenSpec's.

### Which path to use

| Work | Path |
|---|---|
| Feature, contract change, or a change touching 3+ files | `/openspec-propose <TICKET> <short description>`. Start with `/openspec-explore`, in the same session, if design choices are open or it is Tier 3 |
| Removing or renaming anything callers can see (endpoint, field, message), including duplicate endpoint versions | The same path: it's a contract change, Tier 3 |
| Small bug fix in one or two files, no contract change | `/aidd:quick-fix <TICKET>` |
| Refactor or optimisation that callers can't see | `/aidd:refactor <TICKET> <short description>` |
| Capture how existing code behaves, before changing it | `/aidd:spec-baseline plan`, then `/aidd:spec-baseline <capability>` |
| Changing what the product is for, or its roadmap (new projects) | Update `docs/product/`, with a person's approval, before proposing |
| Production is broken now | `/aidd:hotfix`: a person runs it and decides every step |
| Checking specs, stale work and dependencies | `/aidd:health` |

If the user asks for work without naming a path, say which one fits and why, and wait. A design choice is **open** when there is more than one sensible way and the user would notice the difference or it is costly to change later.

### Who leads each step

| Step | Leads | How |
|---|---|---|
| 1. Explore | `/openspec-explore` | **superpowers:brainstorming** leads the conversation: why, two or three approaches with your recommendation, then the design. Our ending replaces its own: show the design in the conversation, get the user's approval, recommend `/openspec-propose`. Write no design document. A question that isn't heading for a change needs no brainstorming. |
| 2. Propose | `/openspec-propose` | No Superpowers skill. The agreed design goes into `proposal.md` and `design.md`; `tasks.md` is the only plan. |
| **3. Plan approval** | **The user** | Stop and wait. |
| 4. Build | `/openspec-apply-change` | See "Building". |
| 5. Final review | `/aidd:review-pr` | The only final review, done by a fresh agent. |
| 6. Finish | AIDD | Ask before pushing. Open a pull request from `docs/pull-request-template.md`. Never merge locally. |
| **7. Pull request approval** | **The user** | Handle comments with **superpowers:receiving-code-review**. |
| 8. Archive | `/openspec-archive-change` | The last commit on the branch, before the merge, so `openspec/specs/` on `main` always matches the code. |

### Building

- **Branch** `feature/<TICKET>-<name>`, `bugfix/...`, `refactor/...` or `baseline/...` from `main`. Work in the main folder; use **superpowers:using-git-worktrees** only when changes are built in parallel.
- **Test first:** invoke **superpowers:test-driven-development** before the first task and follow it for every task, starting from the scenario the task names. In **baseline** and **refactor** changes, tests pin today's behaviour and must pass before any production change; there is no failing-test step.
- **Proving a test:** seeing it fail before the code exists is the proof that it works, for browser tests too. Break working code on purpose only for rules about access, personal data, deleting or money, or when a test was never seen failing. At most five trials per task, running only the tests concerned. Undo each one at once, check that it's gone, and report which tests stay unproven. This replaces the "revert the fix" step in Superpowers' verification skill.
- **Failures:** when a test fails unexpectedly, invoke **superpowers:systematic-debugging** before changing code.
- **8 or more tasks, or any refactor:** invoke **superpowers:subagent-driven-development** with `tasks.md` as its plan and the delta specs as its spec. Keep its review after each task. Stop following it after the last task: no final review of its own, no branch-finishing skill. If `tasks.md` has no `### Task <number>:` headings, add them first. Subagents never edit `tasks.md`. Tell each implementer to read "Building" here before starting.
- **Fewer tasks:** work through them yourself with `/openspec-apply-change`.
- **What to run:** per task, the tests it names and the test suite of the module or app it changes. Once, after the last task, the full verify command from `AGENTS.md`. This replaces what the skills say about full suites. While a test is expected to fail, run only that file, with the short time limit from `AGENTS.md` if it gives one; the failure must still show the missing behaviour, not a slow start. The final run uses the normal limits.
- **Ticking:** invoke **superpowers:verification-before-completion** before the first tick and apply it to every tick. Tick a task only when everything its text asks for is true and, with subagents, its review is clean.
- **Commits:** one per task, before starting the next. Fixes after a review are commits of their own; don't rewrite history. Commit ticks at the latest with the final check.
- **Never** weaken, skip or delete an existing test to get a green build. Never change production code in a baseline change, apart from a trial that you undo.
- **Leave alone unless a task requires it:** `api/`, database migrations, security configuration, CI pipeline files, `.claude/`, `CODEOWNERS`.

**Blocked tasks.** A task is blocked only when its own work is finished and a check fails because of failures that already exist on `main`. Prove it by running the same command on a clean checkout of `main` in a temporary worktree and comparing failing tests by name. Leave the task unticked and add an indented line starting with `BLOCKED`: the command, the failing modules, how many tests, the `main` commit, the ticket or `NOKEY`. A subagent that reports BLOCKED is just stuck; that is not this. When only blocked tasks remain, the building is finished: still run the full verify command and the final review.

### Decide or ask

This replaces Superpowers' "rulings, not stalls" and settles when OpenSpec's "pause and ask" applies.

| Decide yourself | Ask the user |
|---|---|
| Names, file layout, order of tasks, test set-up | Anything users or callers can see that the spec doesn't settle, including accepting a known gap |
| Which existing pattern to follow | A spec, design decision or task that is wrong, or work beyond them |
| Small fixes inside the task | Security, personal data, deleting or changing stored data, a new dependency |
| | `docs/product/`, `constitution.md`, an ADR |
| | An existing assertion that has to change, or a failure you can't explain |

- **Asking doesn't mean stalling:** finish the tasks that don't depend on the answer, then ask everything at once with your recommendation.
- **If the plan has to change,** get the user's OK, update it with `/openspec-update-change`, then continue. Never let code and plan drift apart.
- **Keep a record.** Before the final review, copy the decisions you made yourself, except trivial ones, into `design.md` (or `proposal.md` if there is none) under `## Decisions made while building`: what, why, and what it costs if wrong. Repeat them in the pull request.

### Skills

Invoke the skills named above by these exact names, through the Skill tool. Superpowers asks you to check for a skill before every action: this is the answer. Other skills may add know-how, for example about a library, but never replace these.

| Skill | Status |
|---|---|
| `superpowers:brainstorming`, `superpowers:test-driven-development`, `superpowers:systematic-debugging`, `superpowers:subagent-driven-development`, `superpowers:verification-before-completion`, `superpowers:receiving-code-review`, `superpowers:using-git-worktrees` | Used, only where named above and in the `/aidd:` skills |
| `superpowers:writing-plans`, `superpowers:executing-plans` | Replaced by `tasks.md` and `/openspec-apply-change`. Never write to `docs/superpowers/` |
| `superpowers:requesting-code-review` | Replaced by `/aidd:review-pr` |
| `superpowers:finishing-a-development-branch` | Replaced by steps 6 to 8 |
| `superpowers:using-superpowers`, `superpowers:dispatching-parallel-agents`, `superpowers:writing-skills`, `superpowers:diagnosing-superpowers` | Not part of any path |
| `openspec-explore`, `openspec-propose`, `openspec-apply-change`, `openspec-update-change`, `openspec-archive-change` | Used, as above |
| `openspec-sync-specs` | Only as part of archiving |
| `openspec` | Only for questions about OpenSpec and its configuration |

### Before you start

- **Baseline first.** If the code a change touches has no living spec in `openspec/specs/`, say so before planning, and recommend `/aidd:spec-baseline` for that area. Continue without it only if the user explicitly agrees (bugs through `/aidd:quick-fix` are the exception). Behaviour that doesn't exist yet needs no baseline: its first spec comes from the change that adds it.
- **No ticket:** use `NOKEY` wherever a ticket key goes (branch names, commit messages).
- **Branch from `main`**, not from another unmerged change, unless the user asks.

### Other rules

- OpenSpec's skills are generated by `openspec init` and refreshed by `openspec update`. Don't edit them by hand; change the AIDD preset instead. Our own skills come from the `aidd` plugin and are named `/aidd:<skill>`.
- When the work is done, give a short summary: what changed, how it was tested, the suggested risk tier, and anything you were unsure about.
