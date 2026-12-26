# Tasks

Rules for every task: no result, right, page or text changes; applied migrations stay untouched; no existing assertion changes; tests remove their own records and never reset the database. Run only the named test files, plus `npm run lint` and `npm run typecheck`.

## 1. Generated files

### Task 1.1: The schema file and the check of both files

- [x] 1.1 First add `tests/db/generated-files.test.ts`, which compares the types and the schema with the committed files, and see it fail for the missing schema file. Then replace `scripts/db-types.js` by `scripts/generated-files.ts` (design.md), with the commands `db:types` and `db:schema`, and commit `supabase/schema.sql`. The message of a failed comparison names the command to run. Verify with `npm run verify:db -- tests/db/generated-files.test.ts`; running each command again changes nothing. Name the command and the file in `AGENTS.md` (commands, layout, and that a function is copied from the schema file and not from an old migration) and `docs/architecture.md`. Commit: `NOKEY: Commit the current schema, and check the generated files`

## 2. The app's own code reads real answers

### Task 2.1: Organisers, the admin, deciding and an event's page

- [x] 2.1 Let the database tests run the app's own code (design.md), and add `tests/db/app-answers.test.ts`: one test for each answer in the table of design.md but the emails, with every field filled and the whole result compared. They pass on today's code; report that they were never seen failing. Verify with that file. Commit: `NOKEY: Read the database's answers through the app's own code`

### Task 2.2: Emails

- [x] 2.2 Add the tests for the three kinds of due emails, through `sendAllDueEmails()` and the stand-in for the email service: a sent event, a change, a decision, a report and a quiet source. What is due for others in the local database is set aside and brought back. Verify with that file and `tests/db/event-emails.test.ts`. Commit: `NOKEY: Read due emails through the app's own code`

## 3. One rule for an event's state

### Task 3.1: Pin every state

- [x] 3.1 In `tests/db/manage-own-events.test.ts`, add a test that passes today: `my_events()` and `my_event()` give the same state for each case: waiting, published, published by hand, refused, hidden after approval, over, cancelled, and where two apply: refused and over, cancelled and over, cancelled and hidden, waiting and over. A withdrawn event isn't listed. Verify with that file. Commit: `NOKEY: Pin every state of an organiser's events`

### Task 3.2: The migration

- [x] 3.2 Add the migration `20261226110000_state_of_own_events.sql`: `create or replace function public.my_events()`, copied from `supabase/schema.sql` in the style of the migrations, with `public.event_state(e.id)` in place of the rule. Apply it with `npx supabase migration up` and refresh both generated files. Verify with the tests `manage-own-events`, `organiser-accounts`, `app-answers` and `generated-files`: the rights are as before, also for a visitor. Name it in `docs/architecture.md` if that describes the rule. Commit: `NOKEY: Ask event_state() for an organiser's list`

## 4. Finish

### Task 4.1: Final check

- [x] 4.1 Run `npm run lint`, `npm run typecheck` and `openspec validate --all --strict`; the pull request's pipeline runs the full verify command and the slow suites. Commit: `NOKEY: Finish keeping the app and the database in step`
