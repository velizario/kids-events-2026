# Tasks

Rules for every task: pages, statuses and texts stay the same; no existing assertion changes; no personal data in logs. Run only the named test files, plus `npm run lint` and `npm run typecheck`. While a test is expected to fail, run only its file.

## 1. Pin today's behaviour

### Task 1.1: Tests that pass today

- [x] 1.1 Add what no test covers yet, without touching production code; all of it must pass on today's code.
  - `tests/browser/lost-connection.spec.ts`: the browser's request for a step is aborted, as in "when the answer gets lost" in `tests/browser/submit-event.spec.ts`. The page then shows its notice for no answer, and what was typed is still in its fields. Four cases: signing in with an address, a report with a kind and a text, refusing an event with a reason, and one page without fields (cancelling an own event). Use the texts from `app/texts/` for the notices.
  - `tests/review-event.test.ts`, in "when the database fails": an answer in an unexpected form when the event is loaded (for example `{}`) is the error page with status 503 and one `review_not_loaded` in the log.
  - Verify with `npx playwright test tests/browser/lost-connection.spec.ts` and `npm test -- tests/review-event.test.ts`. Commit: `NOKEY: Pin what a lost connection and a broken answer show`

## 2. One way to call the database

### Task 2.1: The helper, the file for search engines and the counts

- [x] 2.1 Write two failing tests first and see each fail:
  - `tests/listed-site.test.ts`: when `upcoming_event_ids` fails (`app.database.failFunction`), `/sitemap.xml` answers 503 and the log has `sitemap_failed` with the request's `cf-ray` as its ID and `"code":"XX000"`.
  - `tests/counting.test.ts`: when `count_visits` fails, the page is still 200, and the log has `count_failed` with the request's `cf-ray` as its ID and the code.

  Then add `callDatabase()` to `app/lib/supabase.server.ts` as in design.md, and use it in `app/routes/sitemap.ts` and `app/lib/count-visits.server.ts`. `countAfterAnswer()` gets the request as its first argument, from `workers/app.ts` and `app/routes/count-click.ts`. The sitemap's log keeps its reason. Verify with both files and `tests/site.test.ts`. Commit: `NOKEY: Call the database through one helper, and log its code for the sitemap and the counts`

### Task 2.2: Organisers and the admin

- [x] 2.2 Write a failing test first in `tests/my-events.test.ts` and see it fail: when `is_admin` fails, the page is still 200 without the link to the admin's pages, and the log has `admin_not_checked` with the request's ID and the code, and neither an address nor a token. Then let `askAsOrganiser()` and `askAsAdmin()` use the helper, and `isAdmin(request, organiser)` use `askAsOrganiser()`. The admin's shared time limit stays: it starts with the first question, not before. Verify with the tests `my-events`, `my-event`, `change-event`, `delete-account`, `admin` and `admin-event`. Commit: `NOKEY: Ask as an organiser and as the admin through the helper, and log a failed is_admin`

### Task 2.3: Deciding, reporting and emails

- [x] 2.3 Let `loadReview()`, `decide()`, `sendReport()` and `ask()` in `send-emails.server.ts` use the helper. `loadReview()` and `decide()` pass on the time limit that they are given, and `loadReview()` still takes a row in an unexpected form for a failure. The other four callers stay (design.md); say so, and why, in the comment on the helper. Verify with the tests `review-event`, `report-event`, `send-emails` and `emails`. Commit: `NOKEY: Decide, report and take due emails through the helper`

## 3. The browser got no answer

### Task 3.1: One helper for a lost connection

- [x] 3.1 Add `sendOrKeep()` in `app/lib/send-or-keep.ts` as in design.md. Use it in the `clientAction` of `admin`, `admin-event`, `delete-account`, `my-event`, `report-event`, `review-event` and `sign-in`, and in `keepWhatWasTyped()` in `app/lib/submission-steps.ts`, which still handles 413. `instanceof TypeError` is then in one place of `app/`. Verify with `npx playwright test tests/browser/lost-connection.spec.ts tests/browser/submit-event.spec.ts`. Commit: `NOKEY: Notice a lost connection in one place`

## 4. Small remains

### Task 4.1: IDs, unused code and the collectors' dates

- [x] 4.1 In one commit:
  - `app/domain/element-ids.ts` takes over all of `app/components/submission-field-ids.ts` and `app/components/review-field-ids.ts`, which go, and `NOTICE_ID` from `app/components/notice.tsx`. No file re-exports them.
  - Remove `toDecision` from `app/texts/admin-bg.ts`, and the word `export` from `MESSAGE_LIMIT`, `REASON_LIMIT`, `TEXT_LIMITS`, `WaitingEvent` and `Hall`.
  - Add `groupDates()` to `collector/source.ts` as in design.md, and use it in `opera.ts`, `theatre-sofia.ts` and `puppet-theatre.ts`. What is skipped and logged stays the same.

  Verify with the tests `opera`, `theatre-sofia`, `puppet-theatre`, `collect` and `submission`, and `npx playwright test tests/browser/review-event.spec.ts tests/browser/submit-event.spec.ts`. Commit: `NOKEY: Move shared IDs, drop unused code and group dates once`

## 5. Finish

### Task 5.1: Documents and final check

- [x] 5.1 Bring `docs/architecture.md` up to date: the helper with its four exceptions, `send-or-keep.ts`, `element-ids.ts`, and flows 17 and 12. Count the lines of `app/`, `workers/` and `collector/` before and after for the pull request. Run `npm run lint`, `npm run typecheck` and `openspec validate --all --strict`; the pull request's pipeline runs the full verify command and the slow suites. Commit: `NOKEY: Finish the one way to call the database`
