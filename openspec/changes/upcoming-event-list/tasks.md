# Tasks

Scenario names refer to `specs/event-list/spec.md` (EL) and `specs/event-records/spec.md` (ER). Decisions refer to `design.md`. Every commit message ends with the usual co-author line.

## 1. Stored events and access rules

- [x] 1.1 Create the tables with their access rules, and the command that tests them (decisions 1, 2 and 7). First add `vitest.db.config.ts`, the `verify:db` script, the `tests/db/` exclusion in `vitest.config.ts`, and `tests/db/event-access.test.ts` covering ER "Event with several performances", "Details not known", "Deleted event", "New event", "Published event", "Unpublished event", "Visitor tries to change events" and "Signed-in user tries to change events". See them fail because the tables are missing, then add the migration with tables, index, rights and row rules, and apply it with `npx supabase migration up`. Update `AGENTS.md` (commands, testing rules), `README.md` (check commands) and `docs/architecture.md` (data). Verify: `npm run verify:db` passes; it fails with a clear message when pointed at a closed port; `npm test` doesn't run the database tests. Commit: `NOKEY: Store events and let visitors read published ones`
- [x] 1.2 Refuse invalid records. Add failing tests in `tests/db/event-rules.test.ts` for every case in ER "Invalid event", "Invalid performance" and "Repeated performance", then add the constraints in a new migration. Verify: `npm run verify:db` passes. Commit: `NOKEY: Refuse invalid event records`

## 2. Choosing the cards

- [x] 2.1 Add the `upcoming_event_cards` function in a new migration (decision 3). Failing tests first, in `tests/db/upcoming-event-cards.test.ts`, called as a visitor with fixed moments: EL "Events on different days", "Unpublished event", "Friday and Saturday", "Order across days", "Same start time", "Days follow Sofia time", "Day when the clocks change", "Several performances", "Started event with a known end", "Ended event", "Started event without an end time" and "Earlier performance has ended"; also a performance running past midnight, page size and offset, and the 100-row limit. Record in `AGENTS.md`, replacing its TODO, where business rules live, and add the function to `docs/architecture.md`. Verify: `npm run verify:db` passes. Commit: `NOKEY: Choose and sort the upcoming event cards`
- [x] 2.2 Read one page of cards in `app/lib/events.server.ts` (decision 4), with the `db:types` script and the committed `app/lib/database.types.ts`. Failing tests first, in `tests/db/event-page.test.ts`: 60 cards give pages of 25, 25 and 10 with "more" only on the first two; exactly 25 cards give no "more"; and with the first page's moment, "Time passes while scrolling" holds. Add `db:types` to the commands in `AGENTS.md`. Verify: `npm run verify:db` passes. Commit: `NOKEY: Read upcoming events 25 cards at a time`

## 3. Home page

- [x] 3.1 Build the event card in `app/components/`, with texts and formats in `app/texts/bg.ts`. Failing tests first, in `tests/event-card.test.ts`, on the HTML from `react-dom/server`: EL "Complete event", "Open-ended ages", "Price range", "Only a lowest price", "Free event" and "Nothing but title and time", a picture for every category, and the picture hidden from screen readers. Adjust the TypeScript settings for tests if importing components needs it. Verify: `npm test -- tests/event-card.test.ts` passes. Commit: `NOKEY: Show an event as a picture card`
- [ ] 3.2 Show the list on the home page, page by page, and fail visibly (decisions 5 and 6). Failing tests first, in `tests/home.test.ts`, with a stand-in database: EL "Page without scripts", "No upcoming events", "Next year", "Page after the last one", "Invalid page address" for the page number, "Database can't be reached", "Database never replies" and "Failure is logged", and weekend headings that differ only in style. Move the log code from `health.ts` to `app/lib/log.server.ts`; `tests/health.test.ts` must pass unchanged. Give the home page test in `tests/site.test.ts` a stand-in database and keep its assertions, as approved in the proposal. Remove the "Подготвяме сайта." text, and update `docs/architecture.md` (main flows, components) and `AGENTS.md` (how existing tests work). Verify: `npm test` passes. Commit: `NOKEY: Show upcoming events on the home page`

## 4. Loading while scrolling

- [ ] 4.1 Add `GET /upcoming-events` (decision 5). Failing tests first, in `tests/upcoming-events.test.ts`, with a stand-in database: the next cards as JSON for a page and moment, EL "Invalid page address" for page number and moment, and 503 with a log entry when the database fails. Add the address to `docs/architecture.md`. Verify: `npm test -- tests/upcoming-events.test.ts` passes. Commit: `NOKEY: Serve the next event cards as data`
- [ ] 4.2 Decide what the list shows as pages arrive, in `app/domain/event-list.ts`. Failing unit tests first, in `tests/event-list.test.ts`: EL "A day is split between two loads", "A new event appears while scrolling", and the loading, failed, tried again and finished states. Verify: `npm test -- tests/event-list.test.ts` passes. Commit: `NOKEY: Join event pages into one list`
- [ ] 4.3 Load more cards on scroll, tested in a real browser (decision 7). First add `@playwright/test` 1.66.1, its configuration, the `verify:browser` script and `tests/browser/event-list.spec.ts` covering EL "100 cards", "Exactly one page", "Connection lost while scrolling" and "Trying again", the announcements for screen readers, and no sideways scrolling at 320 and 390 pixels wide. See the scrolling tests fail because nothing loads, then add the hook to the home page. Update `AGENTS.md` (commands, testing rules), `README.md` (check commands, installing the browser) and `docs/architecture.md` (main flows). Verify: `npm run verify:browser` passes, and `npm test` doesn't run the browser tests. Commit: `NOKEY: Load more events while scrolling`

## 5. Sample events and pipeline

- [ ] 5.1 Add made-up events in `supabase/seed.sql` (decision 9). Failing test first, in `tests/db/sample-events.test.ts`: run the file inside a transaction that is rolled back, and check that it gives at least 60 upcoming cards, events on all seven weekdays, every category, an unpublished event, an event with two performances on one day, and one with details missing. Update `README.md` (what you see, renewing the dates). Verify: `npm run verify:db` passes. Commit: `NOKEY: Add sample events for local use`
- [ ] 5.2 Run the database and browser tests on every pull request (decision 8). Configuration only, so there is no failing test. Add `.github/workflows/project-checks.yml`, and name both jobs in `docs/architecture.md`. Verify: each job's commands pass locally in the same order, and the file parses as YAML. Commit: `NOKEY: Test the database and scrolling on every pull request`

## 6. Final check

- [ ] 6.1 Check the whole change. Verify: `npm run verify`, `npm run verify:db`, `npm run verify:browser` and `openspec validate --all --strict` pass, and the running site shows the sample events and loads more on scroll. Fix what fails, and commit only if something changed: `NOKEY: Fix findings from the final check`

## Workflow follow-up

- Run `/aidd:review-pr`, then open the pull request with the manual checks from `proposal.md`.
- After approval, archive the change with `/openspec-archive-change` as the last commit.
