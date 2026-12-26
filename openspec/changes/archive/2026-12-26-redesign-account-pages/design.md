# Design: redesign-account-pages

## Context

The look is described in `docs/design.md`. Most parts exist: `FormOpening`, `Confirmation`, `Part`, `EventPicture`, `CARD_BACKGROUNDS`, `CARD_CORNERS`, `pageSides()` and the button classes. These pages are one column (`max-w-xl`) with white boxes today.

## Goals / Non-Goals

**Goals:** the look of `mockup.html` at 320, 390 and 1280 pixels; the same behaviour, focus, IDs and order as today; every page still works without scripts.

**Non-Goals:** new functions for organisers or the admin; other texts; new shared components with many options.

## Decisions

Chosen by the owner on 2026-12-26:

1. **Restyle and use wide screens,** but keep what the pages do and their texts.
2. **Events as coloured cards with their drawing,** smaller than on the home page.
3. **The admin's page stays plainer:** colours and headings, no drawings, what waits first, two columns when wide.
4. **The page for deciding and the one for deleting an account are included.**
5. **The details in the mockup:** the marks of the states, the red numbers, the two steps side by side below the event, the star at sign-in, the yellow box, and the map on „Профилът е изтрит“.

Proposed, not seen by the owner:

6. **`my_events()` returns `category`** in a new migration, which drops and makes the function anew with the same body and rights. *Alternatives:* asking `my_event()` for each event costs one request per card; one drawing for all needs no migration, but isn't what the owner chose.
7. **The colour of a card goes by its place** in the list, with the colours for the `cream` background (`cardColour`). It leaves out yellow, on which the badge „Публикувано“ would stand out less. On its own page an event has `eventColour()`, as on its public page.
8. **Marks of states are decoration** (`aria-hidden`); the word says it all.
9. **The number is part of the heading,** so screen readers hear it. It isn't there for zero, where the text already says that nothing waits.
10. **The opening becomes `PageOpening`,** because not every page with it has a star now. The star's line is shown where there is a required field.
11. **Sign-in explains the star** although the mockup leaves it out: a mark without an explanation is a guess.
12. **`EventDetailsView` gets a choice for the wide layout,** apart from `isPreview`, so that the preview while sending an event stays one column.
13. **`Part` loses its flag for the admin's page:** its space comes from the page around it. The IDs that links lead to stay.

## Decisions made while building

- **The description on the admin's pages stays below the card,** as on the public page, although the mockup had it in the right column. The box says „Ето как ще изглежда страницата му“, so it should look like that. If wrong: one layout more in `event-details.tsx`.
- **Deleting an account and the step for the code have the width of sign-in** (600 px in line with the header). The mockup showed only the first step wide. If wrong: a class.
- **„Към всички събития“ keeps its words.** The mockup said „Обратно към…“, but the texts were to stay. If wrong: one text.
- **Every part of these pages now has its ID,** not only on the admin's pages. It replaces the flag of decision 13. If wrong: nothing breaks.
- **The dot between state and date in the admin's search is a full stop now,** because `docs/design.md` rules such dots out and named this one for this change.
- **No subagents for building:** seven tasks, below the eight from which they are required. The final review is by a fresh agent.
- **Tests never seen failing:** in "Something waits", the test data was corrected in the same step as the code was written. The test had failed before, for lack of any number. All other new tests failed for the right reason first.

## Personal data

Nothing new. An organiser sees their own address and events, and the admin what they see today. The new column is the kind of an event.

## Tests

Vitest with the stand-in database for the cards, the numbers and the star; the existing browser tests for the whole ways; `tests/db/` for the new column. That nobody sees the events of others is tested in `tests/db/organiser-accounts.test.ts` and has to pass unchanged. Pure looks are compared with the mockup in screenshots and get no test.

## Rollback plan

- Going back to the previous version of the site is enough: it ignores the new column.
- If the function itself were wrong, a new migration makes it again as in `20261225110000_manage_own_events.sql`. No data is touched either way.

## Risks / Trade-offs

- **A function that is dropped loses its rights.** The migration takes them from everybody and gives them to `authenticated` only, and the database tests check that.
- **Accounts are off online,** so the owner sees these pages only locally until they are switched on. The page for deciding on a sent event is reached by a link in an email, and emails aren't set up either.
