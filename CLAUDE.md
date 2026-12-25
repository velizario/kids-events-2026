# CLAUDE.md

<!-- Managed by AIDD: /aidd:update replaces this file. Put repo-specific instructions in AGENTS.md. -->

@AGENTS.md
@constitution.md

## How work runs here

**OpenSpec** owns every decision and everything we keep: specs, design, tasks. **Superpowers** owns the method inside a step. **AIDD** owns the moves between steps. These rules are binding and win over any skill's own instructions.

### Which path

| Work | Path |
|---|---|
| Feature, contract change, or 3+ files | `/openspec-propose <TICKET> <description>`; first `/openspec-explore`, in the same session, if a design choice is open or it is Tier 3 |
| Removing or renaming anything callers can see, including duplicate endpoint versions | The same: a contract change, Tier 3 |
| Small bug in one or two files, no contract change | `/aidd:quick-fix <TICKET>` |
| Refactor or optimisation that callers can't see | `/aidd:refactor <TICKET> <description>` |
| Writing down how existing code behaves | `/aidd:spec-baseline` |
| What the product is for, or its roadmap | Update `docs/product/` first, with the user's approval |
| Production is broken now | `/aidd:hotfix`: a person runs it and decides every step |
| Upkeep | `/aidd:health`, `/aidd:architecture`, `/aidd:retro <change>` |

- **No path named?** Say which one fits and why, and wait.
- **Open design choice:** there is more than one sensible way, and the user would notice the difference or it is costly to change later.
- **Baseline first:** if a change touches existing behaviour without a living spec in `openspec/specs/`, recommend `/aidd:spec-baseline` before planning. Continue without it only if the user agrees. Quick fixes don't need one.
- **No ticket:** write `NOKEY` where its key would go.

### Steps

| Step | How |
|---|---|
| 1. Explore | `/openspec-explore`, led by **superpowers:brainstorming**: why, two or three approaches with your recommendation, the open decisions, the design. It ends in the conversation with the user's approval and a recommendation to propose: no design document. Plain questions need no brainstorming |
| 2. Propose | `/openspec-propose`, without Superpowers. The agreed design goes into `proposal.md` and `design.md`; `tasks.md` is the only plan |
| **3. Plan approval** | **The user.** Stop and wait |
| 4. Build | `/openspec-apply-change`, see "Building" |
| 5. Final review | `/aidd:review-pr`, by a fresh agent: the only final review |
| 6. Finish | Ask before pushing. Open a pull request from `docs/pull-request-template.md`. Never merge locally |
| **7. Approval** | **The user.** Handle comments with **superpowers:receiving-code-review** |
| 8. Archive | `/openspec-archive-change` as the last commit before the merge |

### Exploring

- **Open decisions:** once the approach is chosen, list every open decision that isn't yours to make, including what users see when something goes wrong. Ask in rounds: all questions that don't depend on each other, numbered, each with your recommended answer. This replaces brainstorming's one question at a time. Look up facts yourself. You're done when nothing is silently assumed.
- **Terms:** when a word is vague or means two things, ask, and use one word from then on.

### Building

- **Branch** `feature/`, `bugfix/`, `refactor/` or `baseline/<TICKET>-<name>`, from `main`, not from an unmerged change. Use **superpowers:using-git-worktrees** only for changes built in parallel.
- **Test first:** invoke **superpowers:test-driven-development** before the first task and follow it for every task, starting from the scenario it names. In baseline and refactor changes, tests pin today's behaviour instead and pass before any production change.
- **Proving a test:** seeing it fail before the code exists is the proof, for browser tests too. Break working code on purpose only for access, personal data, deleting or money, or when a test was never seen failing: at most five trials per task, with only the tests concerned. Undo each at once, check that it's gone, and report which tests stay unproven. This replaces "revert the fix" in Superpowers' verification skill.
- **Unexpected failure:** invoke **superpowers:systematic-debugging** before changing code.
- **8 or more tasks, or a refactor:** invoke **superpowers:subagent-driven-development** with `tasks.md` as the plan (add missing `### Task <number>:` headings) and the delta specs as the spec. Tell each implementer to read "Building" here. Give small related tasks to one implementer, with one review. Keep its reviews; stop following it after the last task. Subagents never edit `tasks.md`.
- **What to run:** per task, its own tests and the fast suite of the module or app it changes. After the last task, once: the full verify command and every suite `AGENTS.md` marks as slow. Don't repeat a run on unchanged code, not even a subagent's: read its output. If `AGENTS.md` has a `## Test budget`, that decides how much to test and run. While a test is expected to fail, run only its file, with the short time limit from `AGENTS.md`; it must fail because the behaviour is missing, not from a slow start. The final run uses normal limits.
- **Tick** a task only when everything it asks for is true, checked with **superpowers:verification-before-completion**, and its review, if any, is clean.
- **Commit** each task before the next, fixes after a review separately, and ticks at the latest with the final check. Don't rewrite history.
- **Never** weaken, skip or delete an existing test to get a green build. A baseline changes no production code.
- **Leave alone unless a task requires it:** `api/`, migrations, security configuration, pipeline files, `.claude/`, `CODEOWNERS`.
- **Blocked** means only this: the task's work is done, but its check fails on tests that also fail on a clean checkout of `main`, compared by name. Leave it unticked and note below it `BLOCKED`, the command, the failing modules and number of tests, the `main` commit and the ticket. Then finish everything else, including the final run and review.

### Decide or ask

Decide names, layout, order, test set-up, which existing pattern to follow and small fixes yourself. **Ask** about:

1. Anything users or callers can see that the spec doesn't settle, including accepting a known gap.
2. A spec, design decision or task that is wrong, or work beyond them.
3. Security, personal data, deleting or changing stored data, a new dependency.
4. `docs/product/`, `constitution.md`, an ADR.
5. An existing assertion that has to change, or a failure you can't explain.

- **Don't stall:** finish what doesn't depend on the answer, then ask everything at once, with your recommendation.
- **If the plan changes,** update it with `/openspec-update-change` after the user's OK, then continue.
- **Keep a record:** before the final review, list the decisions you made yourself, except trivial ones, in `design.md` (or `proposal.md`) under `## Decisions made while building`: what, why, what it costs if wrong. Repeat them in the pull request.

### Independent mode

Applies only if `.aidd.json` says `"mode": "independent"`; read it before you build. Then, for features, quick fixes, refactors and baselines:

- **After plan approval, go on without stopping** until the pull request is open. The setting is the user's yes to pushing a branch and opening its pull request. A quick fix continues after showing its light spec.
- **Decide point 1 above yourself:** take the option you would recommend. Also change an existing assertion yourself if the approved spec clearly contradicts it. Put both first in the pull request, under **"Please check"**.
- **Everything else stays:** the rest of points 2 to 5, both approvals, every test and review. Never merge or deploy.

### Skills

Use Superpowers' and OpenSpec's skills only where they are named here or in an `/aidd:` skill, by exact name, through the Skill tool. This answers Superpowers' "check for a skill first". Never use `superpowers:writing-plans`, `superpowers:executing-plans`, `superpowers:requesting-code-review` or `superpowers:finishing-a-development-branch`, and never write to `docs/superpowers/`. Other skills may add know-how, not replace these rules. Don't edit OpenSpec's generated skills.

End with a short summary: what changed, how it was tested, the risk tier, your doubts.
