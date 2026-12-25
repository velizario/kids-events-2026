# Tasks

The scenarios are in this change's `specs/`. "Look" means: compare with `mockup.html` in screenshots at 320, 390 and 1280 pixels, also with a notice or a mistake. Existing assertions change only as the proposal's table allows. Each task also runs `npm run lint` and `npm run typecheck`. Pure looks get no test (`## Test budget` in `AGENTS.md`).

## 1. The pages

### Task 1.1: Own events as cards

- [x] 1.1 Add a failing test for "Kinds of event" in `tests/my-events.test.ts` (a workshop and a concert have drawings of their kinds) and one in `tests/db/organiser-accounts.test.ts` (`my_events()` tells the kind). "Somebody else" and "Reload or Back" are regression checks in the existing tests. Then add the migration with `category`, the types, the stand-in, and the page: opening, cards, marks of the states, two columns when wide. Verify: `npm test -- tests/my-events.test.ts`, `npx vitest run` of that database test with the configuration of `verify:db`, `npx playwright test organiser-account`, look. Commit: `NOKEY: Show own events as cards with their drawings`

### Task 1.2: One's own event

- [x] 1.2 Give the page of one's own event its card, and the steps below or beside it. Pure look: the existing tests are a regression check. Verify: `npm test -- tests/my-event.test.ts`, `npx playwright test my-event`, look in each state. Commit: `NOKEY: Redesign the page of one's own event`

### Task 1.3: Sign-in and deleting the account

- [x] 1.3 Add a failing test for "Opening sign-in" in `tests/sign-in.test.ts`, for both steps. "Nothing typed" is a regression check in the existing tests. Then build the opening, the star, the yellow box and the confirmation, and update how the browser tests find the field. Verify: `npm test -- tests/sign-in.test.ts tests/delete-account.test.ts`, `npx playwright test organiser-account my-event admin`, look. Commit: `NOKEY: Redesign sign-in and deleting the account`

### Task 1.4: The admin's page

- [x] 1.4 Add a failing test for "Something waits", "Nothing waits" and "Report closed" in `tests/admin.test.ts`. "Another organiser" is a regression check there. Then build the opening, the numbers and the two columns. Verify: `npm test -- tests/admin.test.ts`, `npx playwright test admin`, look. Commit: `NOKEY: Redesign the admin's page`

### Task 1.5: Deciding on an event

- [x] 1.5 Give the page for a sent event and the admin's page for an event the two columns on a wide screen, with the steps side by side below. The preview while sending an event stays as it is. Pure look: the existing tests are a regression check. Verify: `npm test -- tests/review-event.test.ts tests/admin-event.test.ts`, `npx playwright test review-event admin submit-event`, look, also with a change, a decided event and an event that is over. Commit: `NOKEY: Use wide screens for deciding on an event`

## 2. Documents and final check

### Task 2.1: Documents

- [ ] 2.1 Update `docs/design.md` (which pages have the whole style, the opening, own events, marks of states, numbers, the admin's page, widths) and what is no longer true in `docs/architecture.md`. Verify: every file and value they name exists; `openspec validate --all --strict`. Commit: `NOKEY: Describe the design of the account pages`

### Task 2.2: Final check

- [ ] 2.2 Run the test files this change concerns together, `npm run lint`, `npm run typecheck` and `openspec validate --all --strict`. The test budget leaves the full verify command, browser, database and built-site suites to the pull request's pipeline. Write the decisions made while building into `design.md`. Verify: all pass. Commit: `NOKEY: Finish the redesign of the account pages`

## Workflow follow-up

- Final review with `/aidd:review-pr`, then a pull request with a green pipeline, the owner's approval, and the archive as the last commit on the branch.
