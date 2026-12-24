## 1. Database

- [x] 1.1 Cancelling, withdrawing, changes and deciding on them, with rules for who may do what; tests in `tests/db/` first

## 2. Site

- [x] 2.1 Page of a cancelled event: notice, title, shared links, data for search engines, no calendar files; tests first
- [x] 2.2 Page `/my-events/<id>` for cancelling, taking it back and withdrawing; states in the organiser's list; tests first, also in the browser
- [x] 2.3 Form for a change, filled in, sharing the steps of the form for sending events; tests first, also in the browser
- [x] 2.4 Emails and the admin's pages say what a change is and what differs; tests first

## 3. Texts

- [x] 3.1 Terms, `docs/architecture.md`, `docs/deployment.md`, `AGENTS.md`, brief and roadmap where they describe today's behaviour

## 4. Final check

- [x] 4.1 `npm run verify`, `verify:db`, `verify:browser`, `verify:built`; a real run at phone size; decisions in `design.md`

## Workflow follow-up

- Done: final review with `/aidd:review-pr`, its findings fixed. Archive on this branch.
