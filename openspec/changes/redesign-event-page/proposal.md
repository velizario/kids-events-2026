# Proposal: redesign-event-page

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 2. It changes how one public page looks and folds away dates after the third day. It doesn't touch the database, sign-in, access rules, stored data or addresses.
- **Roadmap slice:** 15, `redesign-event-page`.
- **Agreement:** the owner chose the design from mockups on 2026-12-25. The result is `mockup.html` in this folder. What the owner didn't choose is marked **proposed** in `design.md`.

## Why

The home page has the new look, but a tap on a card leads to a page that still looks unfinished: one narrow column even on a desktop, a white box of details, and dates as plain text. Parents decide on this page, so it should look as finished as the list and make the day and hour easy to find.

## What Changes

- **The card, opened:** the event's drawing, title, ages and price are on one big card in a soft colour, with the large corner of the cards on the home page.
- **Dates:** each day has a small calendar page on the left and its hours on the right, one hour on each line, such as „11:00–11:45 ч.“. „В календара“ stands at the end of the line. A faint line and space separate the days.
- **Many days:** the first three are shown. „Покажете още 3 дни“ opens the rest, also without scripts.
- **Place and organiser** follow the dates in the same block. The area has a line of its own.
- **Description** gets a visible heading, „За събитието“.
- **Wide screens:** the dates, the place and the organiser's button stand beside the card and the description. The site's name in the header lines up with them.
- **Phones:** one column, with the organiser's button at the bottom of the screen, as today.
- **Preview, approval page and the admin's page of an event** show the event in the same look, in one column and with all its days open.

### Not in this change

- The forms, boxes and buttons around the event on those three pages (slices 16 and 17), and the page for reporting a mistake (slice 16).
- The dark foot of the home page on other pages.
- „ч.“ on the cards of the home page.
- What the page says about an event, its data for search engines, and calendar files.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `event-details`: more than three days are folded, each calendar link says its day and hour, the layout on phones and wide screens, and all days in view for those who check an event.

## Impact

- **Code:** `app/components/event-details.tsx`, `event-dates.tsx`, `calendar-page.tsx`, `site-header.tsx`, `event-card.tsx` (its backgrounds are shared), `app/root.tsx`, `app/routes/event.tsx`, a rule in `app/domain/`, texts in `app/texts/bg.ts`.
- **Also visible on:** `submission-preview.tsx`, `event-review.tsx` and `admin-event.tsx`, which show the event with the same component.
- **Documents:** `docs/design.md`, `docs/architecture.md` (flow 4), `docs/product/roadmap.md` only if it marks finished slices.
- **Interfaces, database, dependencies:** none change.
- **Specs:** the code touched has a living spec, so no baseline is needed.

### Existing tests that have to change

They pin what this design changes on purpose. Approving this plan approves exactly these:

| Test | Today | Afterwards |
|---|---|---|
| `tests/event-page.test.ts`, the helper `datesOf()` and the tests that use it | the hours of a day in one paragraph, „11:00, 16:00“ | the same hours, each on its line with „ч.“ |
| `tests/event-page.test.ts`, the name of the calendar link in `CALENDAR_LINK` | „Добавете в календара: Петък, 9 януари 2099 г., 10:30“ | „В календара: Петък, 9 януари 2099 г., 10:30“ |
| `tests/event-page.test.ts`, "links of several dates and times can be told apart" | „Добавете в календара за 11:00: …“, or without the hour for a single one | „В календара“, and in every name the day and the hour |
| `tests/event-page.test.ts`, "Parent opens a saved link: it says so first, and keeps the dates" | finds „9 януари 2099“ in the page's code | finds it in the page's text, because the calendar page splits it |
| `tests/submit-event.test.ts` and `tests/review-event.test.ts`, "shows the event as its page will …" | „ул. Примерна 1 · Красна поляна“ | the address and the area, each on its own |

Any other existing assertion that would have to change is a question for the owner.

## Manual checks before merge

- Look at an event with one day and one with many days on a real phone, and at one on a desktop.
- Compare with `mockup.html`.

## Open questions

None that block the work.
