# Proposal: redesign-home-page

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 2. It changes what every visitor sees and adds one way to filter. It doesn't touch the database, sign-in, access rules or personal data.
- **Roadmap slice:** none yet. The roadmap's first version is finished; task 4.1 adds this slice and those that follow it. Approving this plan approves that change to `docs/product/roadmap.md`.
- **Agreement:** the owner chose the design from mockups on 2026-12-24. The result is `mockup.html` in this folder. What the owner didn't choose is marked **proposed** in `design.md`.

## Why

The site works but looks unfinished: emoji as pictures, no typeface of its own, one narrow column even on a desktop, and the same plain card everywhere. The owner wants it to look like a proper product before more parents see it.

## What Changes

- **Opening:** a drawn scene of Sofia with the headline „Къде с децата?“. „Детски събития в София“ stays the site's name and the page's main heading for search engines.
- **Days:** each day starts with a tear-off calendar page, on a pale background that changes from day to day.
- **Cards:** big, with one large rounded corner and soft colours that rotate, whatever the category. One under another on a phone, three in a row on a desktop.
- **Pictures:** our own drawings replace the emoji, three for each category. An event has the same drawing on its card and on its page.
- **Shortcuts:** „Събота и неделя“, „Безплатни“ and „Сутрин“ beside the filters.
- **Every page:** the new colours, the Sofia Sans typeface from our own site, and a header with the site's name that leads home.
- **Design rules** in `docs/design.md`, so that later pages match.

### Not in this change

- New layouts for the event page, the forms and the pages for organisers and the admin. They follow as changes of their own.
- Real photos or posters, a logo, and the product's name.
- The look of the emails.

## Capabilities

### New Capabilities

- `site-appearance`: what all pages share: the header, the typeface and readable colours.

### Modified Capabilities

- `event-list`: the opening, the calendar page of each day, cards on narrow and wide screens, and drawings.
- `event-search`: shortcuts for common filters.

## Impact

- **Code:** `app/app.css`, `app/root.tsx`, `app/routes/home.tsx`, `app/components/` (card, picture, filters, new header and day heading), a rule in `app/domain/`, texts in `app/texts/bg.ts`.
- **New files:** 21 drawings, the scene, and four font files (Sofia Sans, about 91 KB together, SIL Open Font License) from Google Fonts. No new npm package. Visitors' browsers never contact Google.
- **Interfaces:** none change. Addresses of filtered lists stay as they are.
- **Specs:** all code touched has a living spec, so no baseline is needed.

### Existing tests that have to change

They pin what this design changes on purpose. Approving this plan approves exactly these:

| Test | Today | Afterwards |
|---|---|---|
| `tests/home.test.ts`, all links of the page | no shortcuts | the three shortcuts too |
| `tests/home.test.ts`, "a weekend day differs from other days only in style" | a weekend heading must look different | the look may be the same; the rest of the test stays |
| `tests/event-page.test.ts` and other tests that list all links of a page | no header | the link home in the header too |
| `tests/browser/event-list.spec.ts`, tapping a card's picture | finds the picture by its emoji | finds the drawing |
| `tests/browser/event-list.spec.ts` and `event-list-return.spec.ts`, steps with Tab | two stops before the first card | three more, for the shortcuts |
| `tests/event-card.test.ts`, "has a picture for …", and `tests/event-page.test.ts`, "a complete event shows everything a parent needs" (approved by the owner while building) | find the emoji | find the category's drawing, still hidden from screen readers |

Any other existing assertion that would have to change is a question for the owner.

## Manual checks before merge

- Look at the home page and an event page on a real phone, in daylight and with the brightness down.
- Compare with `mockup.html`.

## Open questions

None that block the work.
