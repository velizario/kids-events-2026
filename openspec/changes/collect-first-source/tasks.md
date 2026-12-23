# Tasks

Scenarios are in `specs/`; "decision N" is in `design.md`.

## 1. Decisions and permission on record

- [ ] 1.1 Write `docs/adr/0002-event-collection.md` from decisions 1 and 2 (GitHub job, no AI, HTML parser), and mark the replaced row in ADR 0001. Write `docs/sources/sofia-puppet-theatre.md`: what was checked on 2026-12-23 (robots.txt, no terms found), and that the theatre agreed in writing to a commercial site, photos and texts. Leave the date of the permission as a clearly marked gap if the owner hasn't given it. No personal details. Verify: `npm run lint`, and a read-through against the proposal. Commit: `NOKEY: Record how and with what permission we collect`

## 2. Database

- [ ] 2.1 Events can hold their source (decision 5). Failing tests first, in `tests/db/event-rules.test.ts`, for "Collected event", "Event typed in by hand" and "Incomplete origin", and for a repeated source and identity. Create the migration with the three columns; run `npm run db:types`. Verify: `npm run verify:db`, `npm run typecheck`. Commit: `NOKEY: Let events hold their source`
- [ ] 2.2 `store_collection()` adds and updates in one step (decision 5). Failing tests first, in a new `tests/db/store-collection.test.ts`, for "Second collection", "Changed title", "Show in two halls", "Hidden event", "One invalid event", and dates on both sides of a change to summer time. Verify: `npm run verify:db`. Commit: `NOKEY: Store a collection in one step`
- [ ] 2.3 It removes what the source removed, within limits. Failing tests first for "Moved performance", "Last performance removed", "Other events", past performances, months outside the period, "Programme suddenly almost empty" and "Accepted by hand". Verify: `npm run verify:db`. Commit: `NOKEY: Follow what the source removes`
- [ ] 2.4 Only the job may call it. Failing tests first, in `tests/db/event-access.test.ts`, for "Visitor or signed-in user", "Collection job" and "Job goes beyond its task". Verify: `npm run verify:db`. Commit: `NOKEY: Let only the job store collections`

## 3. Reading the theatre's pages

- [ ] 3.1 Add `node-html-parser` 9.0.22 as a development dependency, `collector/` to the type check, and saved pages with made-up content in `tests/sources/` (decision 8): two months, an empty month, and shows with and without an age, for a family, with credits in the text. Verify: `npm run typecheck`, and a check that each file is `windows-1251` and has no real names. Commit: `NOKEY: Add saved pages of the theatre`
- [ ] 3.2 Read a programme page (decision 3). Failing tests first, in `tests/puppet-theatre.test.ts`, for "Bulgarian text", "Month without a programme", "Other stage", "Show for adults", "Changed page" (heading, hall, date text, weekday, link) and an hour with one digit. Verify: `npm test -- tests/puppet-theatre.test.ts`. Commit: `NOKEY: Read the theatre's programme`
- [ ] 3.3 Read a show's page. Failing tests first for "Stated age", "Family show without an age", an age above 12, "Usual show", "Credits inside the text" and a text that is too long. Verify: `npm test -- tests/puppet-theatre.test.ts`. Commit: `NOKEY: Read a show's page`

## 4. The collection job

- [ ] 4.1 Fetch pages considerately (decision 2). Failing tests first, in `tests/collect.test.ts` against a small local server on a port from `tests/safe-port.ts`, for the pause, the name, the time limit, a refusal, and a redirect to another host. Tests use a short pause. Verify: `npm test -- tests/collect.test.ts`. Commit: `NOKEY: Fetch a source's pages slowly`
- [ ] 4.2 Run a collection. Failing tests first for "New performance", "Show with many dates", "Theatre's site is down or refuses", "Database can't be reached", "Source without a record", the three months at the turn of a year, the log without secrets, and the exit code. Nothing online is called. Verify: `npm test -- tests/collect.test.ts`. Commit: `NOKEY: Collect the theatre's programme`
- [ ] 4.3 Run the whole path against the local database: saved pages in, events out through `upcoming_event_cards` and `event_details`. A new test in `tests/db/`, expected to pass at once, that removes its own records. Verify: `npm run verify:db`. Commit: `NOKEY: Check a collection from page to list`
- [ ] 4.4 Schedule it (decision 6). Failing tests first, in `tests/deploy.test.ts`, which reads the workflows as text: the schedule and inputs, only `main`, read-only rights, no cancelling, and exactly two secrets, only in the last step. Narrow the existing test about deployment secrets as the design says. Create `.github/workflows/collect.yml`. Verify: `npm test -- tests/deploy.test.ts`. Commit: `NOKEY: Collect every day`

## 5. The site

- [ ] 5.1 The event page shows the last check (decision 7). Failing tests first, in `tests/db/event-details.test.ts` and `tests/event-page.test.ts`, for "Collected event" and "Event that wasn't collected". Extend `event_details()` and the stand-in database. Verify: `npm test`, `npm run verify:db`, `npm run verify:browser`. Commit: `NOKEY: Show when an event was last checked`
- [ ] 5.2 The deployment check accepts an empty list. Failing tests first, in `tests/check-site.test.ts`, for "No upcoming events", and for a home page with neither events nor that text. Verify: `npm test -- tests/check-site.test.ts`, `npm run verify:built`. Commit: `NOKEY: Accept a site without upcoming events`
- [ ] 5.3 Made-up events and their notice go (decision 7). Failing tests first: the steps of a deployment in `tests/deploy.test.ts`, the deletion in `tests/db/` for "First deployment without samples", and pages without the notice in `tests/site.test.ts`. Remove the tests of the two removed requirements, and nothing else. Keep `supabase/seed.sql` for local use and correct its first lines. Verify: `npm test`, `npm run verify:db`, `npm run verify:browser`. Commit: `NOKEY: Remove the made-up events`

## 6. Documents

- [ ] 6.1 `docs/deployment.md`: create the secret key and save it as `SUPABASE_COLLECTOR_KEY`, start a collection by hand, read a failed one, accept fewer performances, stop collection, and check that GitHub's emails arrive. Check each step against the current documentation of Supabase and GitHub. Update `docs/architecture.md`, `README.md`, `AGENTS.md`, and the wording of slices 4 and 8 in `docs/product/roadmap.md`. Verify: each local command runs as written, and a search for the notice and for loading samples online finds only archived documents. Commit: `NOKEY: Explain how collection works`

## 7. Final check

- [ ] 7.1 Check the whole change. Verify: `npm run verify`, `npm run verify:db`, `npm run verify:browser`, `npm run verify:built` and `openspec validate --all --strict` pass. The theatre's site isn't called. Fix what fails, and commit only if something changed: `NOKEY: Fix findings from the final check`

## Workflow follow-up

- The owner does the manual checks before the merge.
- After approval, archive the change as the last commit on the branch.
- After the merge, the owner starts the first collection and does the remaining manual checks.
