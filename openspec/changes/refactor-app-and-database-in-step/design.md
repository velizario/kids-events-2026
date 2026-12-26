# Design

## Context

`npm run db:types` runs `scripts/db-types.js`, which writes `app/lib/database.types.ts` from the local database. The database job of `project-checks.yml` starts that database twice, once for each half of the files in `tests/db/`. A test in `tests/deploy.test.ts` makes sure that no step of that file has a condition, because a skipped check counts as passed. `tests/db/event-page.test.ts` reads the list through `fetchEventPage()`; all other database tests call the functions themselves, and the app's readers import `cloudflare:workers`, which Node.js doesn't have.

## Goals / Non-Goals

**Goals:** a copy that no longer matches the database fails a test before the merge.

**Non-Goals:** the shapes in `tests/stand-in-database.ts`, which stay written by hand; the schema `auth` and the daily jobs in the schema file; declarative schemas of Supabase, where the file and not the migrations would be the source.

## Decisions

### The schema file

- `supabase db dump --schema public`, which asks the local database unless told otherwise, writes only `public`. Tried twice on this machine: the same bytes, and the text of all 68 functions as the migrations have it. It leaves out the comments of `pg_dump` with their versions, and the random `\restrict` lines.
- The script writes line ends as LF whatever the computer, also inside functions, and puts a comment at the top: how the file is made, that nobody edits it, and what isn't in it (the daily jobs and the trigger on `auth.users`).
- `supabase/schema.sql`, not `supabase/schemas/`, which the command-line tool would take for the source.
- One script for both files, `scripts/generated-files.ts`, instead of a second copy of `db-types.js`. It throws if the output isn't what it should be, and writes nothing then.

### The pipeline compares them in a database test

`tests/db/generated-files.test.ts` generates both and compares them with the files. Each test file runs in one half of the job only, so this happens once. A step of its own in `project-checks.yml` would need a condition for that, which the test on the pipeline forbids for a good reason. It also works on one's own computer with `npm run verify:db`, and says which command to run. So the pipeline file doesn't change.

### Reading answers through the app's own code

`vitest.db.config.ts` replaces `cloudflare:workers` by a small module with the address and key of the local database and made-up email settings. A declaration in `tests/db/` gives the module its types for `tsc`. Not `paths` in a `tsconfig` file: Vite reads those (`resolve.tsconfigPaths`), and would build the tests' module into the site. The app's own functions then run in Node.js as they are, including `callDatabase()` and, for the admin, `askAsAdmin()` with a session as the middleware makes it:

| Answer | Read through |
|---|---|
| `admin_overview()`, `admin_site_use()`, `admin_event()` | `loadOverview()`, `loadSiteUse()`, `loadAdminEvent()` |
| `submission_for_review()`, with a change too | `loadReview()` |
| `my_events()`, `my_event()` | `loadMyEvents()`, `loadMyEvent()` |
| `event_details()` | `loadEventDetails()` |
| `take_due_emails()`, `take_due_reports()`, `take_due_alerts()` | `sendAllDueEmails()`, to the stand-in for the email service |
| `upcoming_event_cards()` | `fetchEventPage()`, already there; one more test for the two fields that it never filled |

`admin_find_events()` isn't in the table: it returns columns and not JSON, so the generated types cover them, and `tests/db/admin-controls.test.ts` checks its states.

Each test fills every field and compares the whole result, so a column that is renamed or missing fails. The emails of others in the local database are set aside as in `event-emails.test.ts`, so that a run doesn't mark them as sent.

### `my_events()` asks `event_state()`

The two rules differ in two places, which no event of an organiser reaches: `event_state()` says `withdrawn`, and `my_events()` leaves those events out; and it says `sourceOff` for a published event of a source that is off, but an event that somebody sent has no source. Only somebody who types a source into a sent event by hand in Supabase could see a difference: while that source is off, the list would then show no word for the state and no links to the event. Nothing in the app leads there. `my_event()`, the page of the same event, uses `event_state()` already.

`create or replace` with the same columns keeps the rights, so the migration doesn't give them again.

## Risks / Trade-offs

- [Another version of the command-line tool or of its database image writes the file differently] → both are fixed by `package-lock.json`. After an upgrade the test fails, and running the command again shows the difference.
- [A local database that differs from the migrations, for example after another branch or an edited draft] → the test fails, on this computer or in the pipeline, whose database is always new. Its message names the first line that differs and says that `npm run db:reset` repairs it.
- [`event_state()` is called once for each event of an organiser] → an organiser has few, and `last_change()` is already called in the same way.

## Decisions made while building

- **The pipeline file doesn't change, although the task allowed it.** The comparison is a database test, so it runs in one of the two halves, without a condition on a step. If wrong: a step with a condition, and a changed test of the pipeline.
- **The committed schema comes from a new database, not from the one on this computer.** The first run in the pipeline failed on one line: the local database still had a draft of `my_events()` from before its migration was committed (`e.category::text`). The migration of this change replaces that function, so the local database is right again without a reset. Everything else was the same, byte by byte, on Windows and Linux.
- **The first way to give the tests their module was wrong.** `paths` in `tsconfig.node.json` put it, with made-up keys, into the built site. The task's review and the pipeline's `built-site` job both found it. The declaration replaces it, and a search of the built server code finds nothing of the tests.
- **These tests pin today's behaviour and were never seen failing:** all that read answers through the app's code, the types' comparison, and those for the states. The schema's comparison was seen failing.
- **An old test changes local data:** `tests/db/source-alerts.test.ts` takes the due alerts of the sample sources, so their next try is later. It was like that before, and only concerns local databases.
- **If a run of the test for `admin_site_use()` is stopped in the middle,** the local visit counts stay higher.

## Personal data

None is newly stored or shown. The schema file holds no rows. The tests use made-up addresses and remove their records.

## Rollback plan

Revert the merge. The migration can stay: the previous site works with it. To undo it too, a new migration brings back the text from `20261226100000_kind_of_own_events.sql`. No data needs migrating.
