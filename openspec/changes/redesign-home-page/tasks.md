# Tasks

The scenarios are in this change's `specs/`. "Look" means: compare with `mockup.html` in screenshots at 320, 390 and 1280 pixels.

## 1. What all pages share

### Task 1.1: Colours and fonts

- [ ] 1.1 Add a failing test `tests/colours.test.ts` that computes the contrast of every text, card, day and button colour from `app/app.css` (scenario "Every card and day colour"), and failing checks in `tests/built/built-site.test.ts` that the fonts come from `/assets/` and that no page names another site for fonts, styles or pictures ("No other site is contacted"). Then add the four font files with their licence in `app/fonts/`, the new colour values, the heading font and heading sizes. Check in the browser that text shows when fonts are blocked ("Fonts don't arrive"). Verify: `npm test -- tests/colours.test.ts`, `npm run verify:built`, `npm test`, look at five other pages. Commit: `NOKEY: Add the new colours and the Sofia Sans font`

### Task 1.2: Header on every page

- [ ] 1.2 Add failing tests for "From a shared event", "Page that doesn't exist" and "Header on a narrow phone" in `tests/site.test.ts` and `tests/browser/not-found-page.spec.ts`. Then add the header component and show it in `app/root.tsx`, also above both kinds of error page, and not on a loaded home page. Update the tests that list all links of a page, as the proposal's table allows. Verify: those tests, `npm test`, `npm run verify:browser`. Commit: `NOKEY: Show the site's name on every page`

## 2. The list

### Task 2.1: Drawings instead of emoji

- [ ] 2.1 Add failing tests for "From the card to the page", "Two days" and "Drawing can't be loaded": a unit test of the rule that picks a drawing, `tests/home.test.ts`, `tests/event-page.test.ts` and `tests/browser/event-list.spec.ts`. Then draw three SVG files for each of the seven categories in the mockup's style, and use them in `EventPicture`. Extend `tests/built/built-site.test.ts`: drawings are files under `/assets/`, not inside the page. Change the test that finds the picture by its emoji. Verify: those tests, `npm test`, `npm run verify:built`, look. Commit: `NOKEY: Replace the emoji with drawings`

### Task 2.2: Calendar page for each day

- [ ] 2.2 Add failing tests for "Day this year" and "Day next year" in `tests/day-heading.test.ts` and `tests/home.test.ts`. Then make the day's heading a calendar page. In "a weekend day differs from other days only in style", drop only the check that the style differs. Verify: those tests, `npm test`, `npx playwright test event-list`, look. Commit: `NOKEY: Start each day with a calendar page`

### Task 2.3: Cards and days in soft colours

- [ ] 2.3 Add failing tests for "Day full of theatre", "More cards on the same day" (unit tests of the colour rule, and in the browser while loading more), "Phone", "Desktop" and "Long title on a narrow phone" in `tests/browser/event-list.spec.ts`. Then build the cards, the backgrounds of days and the columns. The focus outline stays visible on every colour. Verify: those tests, `npm test`, `npm run verify:browser`, look. Commit: `NOKEY: Show the events on big cards in soft colours`

## 3. Top of the home page

### Task 3.1: Opening with the scene

- [ ] 3.1 Add failing tests for "First screen of a phone", "Screen reader" and "No events" of the opening, in `tests/browser/event-list.spec.ts` and `tests/home.test.ts`. Then build the opening with the scene, the headline and the links, and the foot of the page. The link for organisers appears only when accounts are switched on, as `tests/no-accounts.test.ts` checks. Verify: those tests, `npm test`, `npm run verify:browser`, look. Commit: `NOKEY: Open the home page with a scene of Sofia`

### Task 3.2: Shortcuts for common filters

- [ ] 3.2 Add failing tests for all scenarios of "Shortcuts choose common filters" and "The chosen shortcut is marked", in `tests/event-filters.test.ts`, `tests/home.test.ts` and `tests/browser/event-filters.spec.ts`, also without scripts. Then add the shortcuts beside the filter panel, in its new look. Update the lists of links and the Tab steps that the proposal's table names. Verify: those tests, `npm test`, `npm run verify:browser`, look. Commit: `NOKEY: Add shortcuts for common filters`

## 4. Documents and final check

### Task 4.1: Documents

- [ ] 4.1 Write `docs/design.md`: colours and which go together, fonts and sizes, the corner, the calendar page, how to draw and add a picture, what to avoid. Name it in `AGENTS.md`. Update `docs/architecture.md` (flows 1, 2 and 7), the "Style" line in `docs/product/brief.md`, and `docs/product/roadmap.md` with this slice and those that follow: event page, forms, organiser and admin pages. Verify: every file and value named in `docs/design.md` exists; `openspec validate --all --strict`. Commit: `NOKEY: Describe the design rules`

### Task 4.2: Final check

- [ ] 4.2 Run `npm run verify`, `npm run verify:browser` and `npm run verify:built`, and look at every kind of page at 320, 390 and 1280 pixels. Copy the decisions made while building into `design.md`. Verify: all pass. Commit: `NOKEY: Finish the redesign of the home page`

## Workflow follow-up

- Final review with `/aidd:review-pr`, then a pull request after the owner's OK, then the archive as the last commit on the branch.
