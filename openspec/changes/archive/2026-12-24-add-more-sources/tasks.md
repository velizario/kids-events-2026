# Tasks

Scenario names refer to `specs/event-collection/spec.md` (EC), `event-list` (EL) and `event-details` (ED) beside it. Decisions refer to `design.md`. Test data is made up, and no test asks a real site. Every commit message ends with the usual co-author line.

## 1. Database

### Task 1.1: Switch sources on and off

- [x] 1.1 Switch sources on and off (decisions 1, 2, 3 and 5). Failing tests first, in `tests/db/`: EC "Switched off while it is read", "No reminders", "Switched on", "Someone else"; all ED scenarios as visitor and signed-in user, also for performances; a source without a row; the sources after the migration. Then add the migration and types; existing tests switch their made-up sources on. Update the seed and `docs/architecture.md`. Verify: `npm run verify:db` and `npm run typecheck` pass. Commit: `NOKEY: Switch sources on and off`

### Task 1.2: List the same event once

- [x] 1.2 List the same event once (decision 7). Failing tests first, in a new `tests/db/repeated-events.test.ts`: all EL scenarios, with a filter that only the repeat fits, and paging. Then add the migration. Verify: `npm run verify:db` passes. Commit: `NOKEY: List the same event once`

## 2. Collecting

### Task 2.1: Collect any source

- [x] 2.1 Collect any source (decisions 3, 4 and 6). First move the puppet theatre's steps behind the common form with all its tests passing unchanged. Then failing tests in `tests/collect.test.ts`: EC "Daily run of a source that is off", "Permission still open", "Source without a record", the database that can't be asked. Verify: `npm test` and `npm run verify:db` pass. Commit: `NOKEY: Collect any source that is on`

### Task 2.2: Read the opera

- [x] 2.2 Read the opera (decision 6). Made-up sample pages with the site's structure in `tests/sources/opera/`. Failing tests first: the EC scenarios of the opera, unexpected pages, several halls, two performances on one day. Then write the reader and its record in `docs/sources/`, without permission. Verify: `npm test` passes. Commit: `NOKEY: Read the opera's children's performances`

### Task 2.3: Read Theatre Sofia

- [x] 2.3 Read Theatre Sofia (decision 6). As 2.2, in `tests/sources/sofia-theatre/`: the EC scenarios of this theatre, the turn of the year, an empty repertoire, unexpected pages. Then the reader and its record. Verify: `npm test` passes. Commit: `NOKEY: Read the children's shows of Theatre Sofia`

## 3. Running it

### Task 3.1: Collect every source daily and guide the owner

- [x] 3.1 Collect every source daily and guide the owner (decision 8; EC "One theatre's site is down"). A test that the workflow has every source of the code, once in the schedule and once by hand, and doesn't stop the others. Names of the new sources in the emails, with a test. In `docs/deployment.md`: switching on and off instead of deleting a row, what a new permission needs. Draft emails to the two theatres in `docs/sources/`. `docs/architecture.md` and `AGENTS.md` where they describe collecting. Verify: `npm run verify` passes. Commit: `NOKEY: Collect every source daily`

## 4. Final check

### Task 4.1: Check the whole change

- [x] 4.1 Check the whole change. Verify: `npm run verify`, `npm run verify:db`, `npm run verify:browser`, `npm run verify:built` and `openspec validate --all --strict` pass. In the running site with the local database: switching a sample source off removes its event from the list and its page, and on brings it back; a repeated sample event is listed once. Commit only if something changed: `NOKEY: Fix findings from the final check`

## Workflow follow-up

- Run `/aidd:review-pr`, fix its findings and archive the change on this branch. Pushing and the pull request wait for the owner.
