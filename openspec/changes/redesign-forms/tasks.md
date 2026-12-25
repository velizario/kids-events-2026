# Tasks

The scenarios are in this change's `specs/`. "Look" means: compare with `mockup.html` in screenshots at 320, 390 and 1280 pixels. Existing assertions change only as the proposal's table allows. Each task also runs `npm run lint` and `npm run typecheck`. Pure looks get no test (`## Test budget` in `AGENTS.md`).

## 1. The forms

### Task 1.1: The star

- [x] 1.1 Add a failing test in `tests/submit-event.test.ts` for "Required and optional" and "Second date": which controls are announced as required, and that the explanation comes before the first field. Then give `FormField` the star, use it in the forms for an event and for a report, and update how the browser tests find the fields. Sign-in and the pages of the admin keep the words. Verify: `npm test -- tests/submit-event.test.ts tests/change-event.test.ts tests/report-event.test.ts tests/sign-in.test.ts tests/review-event.test.ts`, `npx playwright test submit-event my-event report-event`. Commit: `NOKEY: Mark required fields with a star`

### Task 1.2: Choices in view

- [x] 1.2 Change `tests/browser/submit-event.spec.ts` and `tests/browser/report-event.spec.ts` first, so that they fail for "Choosing a kind", "Choosing a reason" and "No reason chosen". Add "No kind chosen" as a failing test in `tests/submit-event.test.ts`: the mistake at the group, and the link to the first choice. Update the helpers and assertions in the proposal's table. Then build the group of radio buttons as pills, with the colour tokens, and use it in both forms. Verify: the three test files of the forms and those browser tests. Commit: `NOKEY: Show all kinds and reasons at once`

### Task 1.3: Writing the kind

- [x] 1.3 Extend the whole-way test with scripts in `tests/browser/submit-event.spec.ts`, so that it fails for "Writing a kind", "Tapping a button" and "Kind that the site doesn't have"; the same test without scripts covers "No scripts". Then add the combobox. Verify: `npx playwright test submit-event`. Commit: `NOKEY: Let senders write the kind of event`

### Task 1.7: One place for buttons, sections and notices

Added by the owner on 2026-12-25. It is a refactor, comes after 1.3 and before 1.4, and keeps the other numbers. Today's look and behaviour stay: no change to text, names, order, IDs or focus. It changes no existing test and adds none.

- [ ] 1.7 Put `MAIN_BUTTON` and `OTHER_BUTTON` in a file of their own in `app/components/` and use them everywhere in `app/`, instead of the definitions in `admin.tsx`, `my-event.tsx` and `sign-in.tsx` and every written-out copy; classes that only one place needs, such as `w-full`, `grow`, margins or `aria-disabled:opacity-60`, stay there. Use one shared `Part` instead of those in `admin.tsx` and `my-event.tsx` and the section inside `Option` in `event-review.tsx`; only the one in `admin.tsx` has `mt-8`, and `Option` also holds a form. Use `Notice` in `submission-form.tsx`, with the space above it and the focus as today, and define `NOTICE_ID` once. Correct in `docs/design.md` where the button classes are found. No button component with options and no other clean-up; a copy that differs in a way that would show stays and is reported. Verify: a search of `app/` finds each of the two class strings once; `npm run lint`, `npm run typecheck`; `npm test -- tests/submit-event.test.ts tests/change-event.test.ts tests/report-event.test.ts tests/sign-in.test.ts tests/review-event.test.ts`; `npx playwright test submit-event report-event my-event organiser-account review-event admin event-filters`; screenshots of the affected pages before and after, at 390 and 1280 pixels, are the same. Commit: `NOKEY: Keep button, section and notice styles in one place`

### Task 1.4: Parts, ages and price

- [ ] 1.4 Add failing tests for "Finding a part" in `tests/submit-event.test.ts` (five headings in order) and `tests/change-event.test.ts` (the same ones), and for "Ticking free after a price" and "Taking the tick back" in one browser test in `tests/browser/submit-event.spec.ts`. "Price left alone" is a regression check, and "Somebody else's event" is covered by the existing tests that refuse others; both are named in the commit. Then build the parts with number and line, the beige fields, the opening, „От“ and „До“ in their groups, „Безплатно“ below the price, the dates without their white boxes, and the wide layout with the header in line. Match the preview's box and buttons. Verify: those tests, `npx playwright test submit-event my-event`, look, also with ten dates and all mistakes, the preview, and the form for changing an event. Commit: `NOKEY: Divide the form for an event into numbered parts`

### Task 1.5: Report form and confirmations

- [ ] 1.5 Add a failing test in `tests/submit-event.test.ts` for "Sending another": the main button leads to the empty form and stands before the way to all events. "Site without accounts" is a regression check in the existing tests. Then build the confirmation card for both pages, and give the report form its opening. Verify: `npm test -- tests/submit-event.test.ts tests/submit-event-account.test.ts tests/no-accounts.test.ts tests/report-event.test.ts`, `npx playwright test submit-event report-event`, look at all three pages. Commit: `NOKEY: Redesign the report form and the confirmations`

### Task 1.6: The same look on the whole site

- [ ] 1.6 Give the filters, the event's page, sign-in, and the pages of organisers and the admin the same fields, choices and secondary buttons. Only classes change: no text, name, order or behaviour. It is pure look, so it gets no new test; the existing ones are a regression check and none may change. Verify: `npm test -- tests/sign-in.test.ts tests/review-event.test.ts`, `npx playwright test event-filters organiser-account review-event admin my-event`, look at each of these pages, also with a mistake and with filters chosen. Commit: `NOKEY: Use the new fields and choices on the whole site`

## 2. Documents and final check

### Task 2.1: Documents

- [ ] 2.1 Update `docs/design.md` (forms, parts and star, fields, choices, secondary buttons, colours and contrast, combobox, corners, confirmation, header) and the flows of both forms in `docs/architecture.md`. Verify: every file and value they name exists; `openspec validate --all --strict`. Commit: `NOKEY: Describe the design of the forms`

### Task 2.2: Final check

- [ ] 2.2 Run the test files this change concerns together, `npm run lint`, `npm run typecheck` and `openspec validate --all --strict`. The test budget leaves the full verify command, browser, database and built-site suites to the pull request's pipeline. Copy the decisions made while building into `design.md`. Verify: all pass. Commit: `NOKEY: Finish the redesign of the forms`

## Workflow follow-up

- Final review with `/aidd:review-pr`, then a pull request with a green pipeline, then the archive as the last commit on the branch.
