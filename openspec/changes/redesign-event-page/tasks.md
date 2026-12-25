# Tasks

The scenarios are in this change's `specs/`. "Look" means: compare with `mockup.html` in screenshots at 320, 390 and 1280 pixels. Existing assertions change only as the proposal's table allows.

## 1. The event page

### Task 1.1: Days as calendar pages with their hours

- [x] 1.1 Add failing tests in `tests/event-page.test.ts` for "Several days" (each hour on its line with „ч.“) and "Two performances on one day" (names of the calendar links), and for the address and the area on lines of their own. Then give `CalendarPage` a small size and a heading level, build the days in `EventDates`, and put the place and the organiser below them in the `day-sky` block. Update the assertions in the proposal's table. An event that is over shows its last date the same way. Verify: `npm test -- tests/event-page.test.ts`, `npm test`, look. Commit: `NOKEY: Show an event's days as calendar pages`

### Task 1.2: The first three days

- [x] 1.2 Add failing tests for "Six days", "Four days", "Three days" and "Page is opened again" in `tests/event-page.test.ts`, and in `tests/browser/event-page.spec.ts` for opening the rest with a keyboard and without scripts, with the focus not covered by the organiser's button. Add failing tests for "Sender looks at the preview" in `tests/submit-event.test.ts` and "Admin decides" in `tests/review-event.test.ts`; "Somebody else" is covered by the existing tests that refuse others, which are named in the commit. Then fold the days after the third, except where an event is checked. Verify: those tests, `npm test`. Commit: `NOKEY: Fold the days of an event after the third`

### Task 1.3: The card, opened

- [x] 1.3 Add a failing unit test in `tests/` for the rule that gives an event its colour (the same each time, all four used, the first without an ID), and failing tests in `tests/event-page.test.ts` that the page's card has that colour and that „За събитието“ is a visible heading. Then build the card with drawing, title, ages and price, and the description, share button, last check and report link below the dates. "Cancelled" stays above everything and the warning just above the dates. Verify: those tests, `npm test`, look, also at a long title, missing details, a cancelled, an unchecked and a past event. Commit: `NOKEY: Open an event as the big card from the list`

### Task 1.4: Phones and wide screens

- [ ] 1.4 Add failing tests for "Wide screen" in `tests/browser/event-page.spec.ts`: the dates beside the card, one organiser's link displayed, the header in line with the content, and the order of Tab. Extend the tests for 320 and 390 pixels with "Narrow phone" and "Phone"; where they already pass, name them as regression checks. Then add the grid, the second link and the wide header. The pages for checking stay in one column. Verify: `npx playwright test event-page`, `npm test`, look, also at the preview, the page for deciding and the admin's page of an event. Commit: `NOKEY: Use the width of a wide screen for an event`

## 2. Documents and final check

### Task 2.1: Documents

- [ ] 2.1 Update `docs/design.md`: the event page's layout and breakpoint, the small calendar page, the table of corners, the colour of an event, and the dot that is gone from `event-details.tsx`. Update flow 4 in `docs/architecture.md`. Verify: every file and value they name exists; `openspec validate --all --strict`. Commit: `NOKEY: Describe the design of the event page`

### Task 2.2: Final check

- [ ] 2.2 Run `npm run verify`, `npm run verify:browser` and `npm run verify:built`; `npm run verify:db` isn't needed, because no database code changes, and it runs on the pull request. Copy the decisions made while building into `design.md`. Verify: all pass. Commit: `NOKEY: Finish the redesign of the event page`

## Workflow follow-up

- Final review with `/aidd:review-pr`, then a pull request, then the archive as the last commit on the branch.
