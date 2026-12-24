# Tasks

Scenario names refer to `specs/event-list/spec.md` (EL), `event-details` (ED) and `event-collection` (EC) beside it. Decisions refer to `design.md`. Test data is made up. Every commit message ends with the usual co-author line.

## 1. Database

### Task 1.1: Know what wasn't checked

- [ ] 1.1 Know what wasn't checked (decision 1). Failing tests first, in `tests/db/upcoming-event-cards.test.ts` or the file that covers it, and `tests/db/event-details.test.ts`: all EL scenarios, just before and after 3 and 10 days, with filters and with paging; ED "Not in the list any more" and "Event that wasn't collected" at the function. Then add the migration, apply it, run `npm run db:types`, and add sample events of a made-up source to `supabase/seed.sql`: fresh, 4 days and 11 days old. Update the data section of `docs/architecture.md`. Verify: `npm run verify:db` and `npm run typecheck` pass. Commit: `NOKEY: Leave out events that weren't checked for long`

### Task 1.2: Remember collections and plan emails

- [ ] 1.2 Remember collections and plan emails (decisions 4, 5 and 6). Failing tests first, in `tests/db/store-collection.test.ts` and a new `tests/db/source-alerts.test.ts`: all EC scenarios that the database decides, the pauses between tries, two runs at once, a wrong and a missing key, each role that is refused, and an existing source after the migration. Then add the migration, apply it, update the types and `docs/architecture.md`. Verify: `npm run verify:db` and `npm run typecheck` pass. Commit: `NOKEY: Remember when a source was last collected`

## 2. For parents

### Task 2.1: Mark events that weren't checked

- [ ] 2.1 Mark events that weren't checked (decision 3). Failing tests first, in the tests of the list and of the event page: EL "Not checked for four days" and "Checked yesterday"; all ED scenarios; the warning comes before the dates; it fits 320 pixels, and the card's link keeps its name. Then change the domain types, loading, components and texts. Verify: the tests concerned, `npm test`, and the browser tests of the list and the page pass. Commit: `NOKEY: Warn about events that weren't checked for long`

## 3. For the owner

### Task 3.1: Email about a quiet source

- [ ] 3.1 Email about a quiet source (decision 5). Failing tests first, in the tests of the emails and of sending them: EC "Scheduled collection never started" through the schedule, "Events leave the list", "Email service is down"; the text names source, time and what to do; a run after a visitor's request doesn't ask; one kind of email failing doesn't stop the other. Then write the email and send it. Update `docs/architecture.md`. Verify: the tests concerned and `npm test` pass. Commit: `NOKEY: Email the owner about a quiet source`

### Task 3.2: Check daily for quiet sources

- [ ] 3.2 Check daily for quiet sources (decisions 6 and 7). Failing tests first, in `tests/daily-checks.test.ts`: EC "Daily check", none quiet, a database that can't be reached, both checks run. Then add the check. Update `docs/deployment.md`: what the email and the red check mean, what to do, how to stop a source, and `docs/architecture.md` and `AGENTS.md` where they describe the checks. Verify: `npm test -- tests/daily-checks.test.ts` passes. Commit: `NOKEY: Check daily for quiet sources`

## 4. Final check

### Task 4.1: Check the whole change

- [ ] 4.1 Check the whole change. Verify: `npm run verify`, `npm run verify:db`, `npm run verify:browser`, `npm run verify:built` and `openspec validate --all --strict` pass. In the running site with the local database, at phone size: the sample events show a mark, a warning and one event only at its address, and the email about the quiet source is in the local inbox. Fix what fails, and commit only if something changed: `NOKEY: Fix findings from the final check`

## Workflow follow-up

- Run `/aidd:review-pr`, fix its findings and archive the change on this branch. Pushing and the pull request wait for the owner.
