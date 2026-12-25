## Summary

What changed and why, in two or three sentences.

- **Ticket:** <TICKET>
- **Type:** feature | bug | refactor | optimisation | baseline
- **OpenSpec change:** `openspec/changes/<change-name>/` (or "light path: see below")
- **Related change in another repo:** <repo and change name, or "none">
- **Written by:** agent (Claude Code) | human | both
- **Risk tier:** 1 | 2 | 3, <one-line reason>

## Light-path spec (small bug fixes only)

- Expected behaviour:
- Actual behaviour:
- Acceptance criteria (Given / When / Then):

## Refactor and optimisation evidence (refactor and optimisation only)

- [ ] Behaviour visible to callers is unchanged
- [ ] All tests green before and after; no existing assertion changed
- Optimisation target and measurement:

| Measure | Target | Before | After | How measured |
|---|---|---|---|---|
| | | | | |

## Baseline (baseline only)

- [ ] No production code changed
- [ ] "Left out of the spec" list reviewed by someone who knows the area

## How it was tested

- [ ] New or updated tests cover the spec scenarios or acceptance criteria
- [ ] The verify command from `AGENTS.md` passes
- [ ] Or: it fails only on tests that also fail on `main`. Blocked tasks, failing modules and ticket: ...
- [ ] `openspec validate --all --strict` passes
- [ ] Manual or integration checks: ...

## Decisions made while building

What the agent decided on its own, why, and what it costs if wrong. Or: none. In independent mode, start with **Please check**: what users will notice, and existing assertions you changed.

## Contracts and compatibility

- [ ] No API, message or database contract changes
- [ ] Or: contract changes are in the proposal and consumers have been told

## Before merge

- [ ] Manual checks from the proposal are done, or none are needed
- [ ] Reviewer approved
- [ ] OpenSpec change archived (`/openspec-archive-change`) as the last commit, so `openspec/specs/` matches the code

## Reviewer notes

Anything you are unsure about, or where the reviewer should look first.
