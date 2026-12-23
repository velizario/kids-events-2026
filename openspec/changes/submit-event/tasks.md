# Tasks

Scenario names refer to `specs/event-submission/spec.md` (ES), `specs/privacy-notice/spec.md` (PN) and `specs/event-records/spec.md` (ER). Decisions refer to `design.md`. Every commit message ends with the usual co-author line. Test data uses made-up organisers and addresses at `example.test`.

## 1. Storing in the database

### Task 1.1: Store a sent event

- [x] 1.1 Store a sent event (decisions 1 and 2). Failing tests first, in a new `tests/db/submit-event.test.ts` that removes its own records: ES "Only what is required", "Something required is missing" for each detail, "Text that is too long", "Unsafe link", "Several dates", "Ten dates", "Invalid date" and "Sent twice", "Changed and sent again", "Too many events" including a repeat at the limit and parallel calls, "Past the form", "Reading the senders", "Another role sends" and "Sending as published"; ER "Visitor tries to change a sent event"; the districts equal `AREA_NAMES`; one invalid performance stores nothing; no error message holds a sent value. The test of the limit must not depend on what else is stored. Then add the migration, apply it with `npx supabase migration up`, and run `npm run db:types`. Update the data section of `docs/architecture.md`. Verify: `npm run verify:db` and `npm run typecheck` pass. Commit: `NOKEY: Store events sent for approval`

### Task 1.2: Delete the sender's email on time

- [x] 1.2 Delete the sender's email on time (decision 7). Failing tests first, in a new `tests/db/delete-old-submissions.test.ts`: ES "Published event", "Event that was never approved", "Not yet", "Events that nobody sent" and "Rejected event"; an event without performances; the function can't be called by a visitor, a signed-in user or the collection job; the daily job is planned once, for that function. Then add the migration and apply it. Update `docs/architecture.md`, and add to `docs/deployment.md` how the owner finds, publishes and deletes sent events and sees that the deletion runs. Verify: `npm run verify:db` passes. Commit: `NOKEY: Delete senders' emails 30 days after the event`

## 2. Pages

### Task 2.1: Check what was typed

- [ ] 2.1 Check what was typed (decision 4). Failing unit tests first, in a new `tests/submission.test.ts`: every rule of ES "Form asks for what a parent needs", "Mistakes are explained and nothing is lost", "An event can have up to ten dates" and "Price is never guessed", at and just past each limit; "Time that the clocks skip", "Summer time" and empty rows; a sentence in Bulgarian for every mistake. Change the validation line in `AGENTS.md`. Verify: `npm test -- tests/submission.test.ts` passes. Commit: `NOKEY: Check the details of a sent event`

### Task 2.2: Show the form and the preview

- [ ] 2.2 Show the form and the preview (decisions 3 and 5). Failing tests first. In a new `tests/submit-event.test.ts`: the empty form with its required and optional fields, ES "Two mistakes", "Value that the form doesn't offer", "Far too much data", "Ten dates", "Preview" with no call to the database, "Changing something", "Page code in a text" and answers that aren't cached; the preview has no calendar links. In a new `tests/browser/submit-event.spec.ts`: the whole way to the preview and back with a keyboard and without scripts, where the focus goes, "Narrow phone" at 320 and 390 pixels, "Leaving the page". Add the address to `tests/routes.test.ts`. Update `docs/architecture.md` with the new flow. Verify: `npm test` and `npm run verify:browser` pass. Commit: `NOKEY: Fill in and preview an event`

### Task 2.3: Send the event

- [ ] 2.3 Send the event (decisions 3 and 6). Failing tests first, with `submit_event` added to `tests/stand-in-database.ts`. In `tests/submit-event.test.ts`: ES "Sent", "Preview left open too long", "Hidden field filled in", "Too many events", "Database can't be reached", a database that never answers, and "Log entry" for both kinds of failure; a repeat gives the same confirmation. In `tests/browser/submit-event.spec.ts`: "Without scripts" to the end, "Reloading the confirmation" and "Sent twice". Add the address to `tests/routes.test.ts`. Update the flow in `docs/architecture.md`. Verify: `npm test` and `npm run verify:browser` pass. Commit: `NOKEY: Send an event for approval`

### Task 2.4: Add the privacy notice and the link on the home page

- [ ] 2.4 Add the privacy notice and the link on the home page (decision 8). Use the responsible name and the email address from `proposal.md`. Failing tests first. In a new `tests/privacy.test.ts`: PN "Reading the notice", "Sender reads the notice", "Responsible person", "Asking for deletion" and "Parent reads the notice". In `tests/submit-event.test.ts` and `tests/home.test.ts`: ES "From the home page". In `tests/browser/submit-event.spec.ts`: the notice fits 320 pixels. Change the three keyboard tests only as the proposal approves, and add the address to `tests/routes.test.ts`. Update `docs/architecture.md`, `docs/product/roadmap.md` and the first section of `AGENTS.md`. Verify: `npm test` and `npm run verify:browser` pass. Commit: `NOKEY: Explain personal data and link the form`

## 3. Final check

### Task 3.1: Check the whole change

- [ ] 3.1 Check the whole change. Verify: `npm run verify`, `npm run verify:db`, `npm run verify:browser`, `npm run verify:built` and `openspec validate --all --strict` pass. In the running site with the local database, at phone size: send an event with three dates, find it unpublished in the database, publish it, see it in the list and on its page, then delete it and see that the email is gone. Look at the form with mistakes and at the preview. Fix what fails, and commit only if something changed: `NOKEY: Fix findings from the final check`

## Workflow follow-up

- Although there are fewer than 8 tasks, they are built with superpowers:subagent-driven-development, because this is Tier 3: a fresh agent for each task, and a review after each.
- Run `/aidd:review-pr`, then open the pull request with the manual checks from `proposal.md`.
- After approval, archive the change with `/openspec-archive-change` as the last commit.
