# Design: redesign-event-page

## Context

See `proposal.md` for the reasons and `mockup.html` for the look. The mockup is a guide for sizes and colours, not code to copy.

`EventDetailsView` in `app/components/event-details.tsx` shows an event on its own page, in the preview, on the page for deciding and on the admin's page of an event. The last three pass `isPreview`. `EventDates` shows the days with `groupPerformancesByDay()`. `CalendarPage` is the `h2` of a day on the home page. `SiteHeader` is `max-w-xl` on every page.

## Goals / Non-Goals

**Goals:** the event page as in the mockup; the same event view on the three pages for checking; no change to loading, sharing, going back, reporting or counting clicks.

**Non-Goals:** new layouts for the pages around the event view; a sticky dates column; animations.

## Approaches compared with the owner

| Approach | Trade-off | Result |
|---|---|---|
| A: the card, opened | Closest to the home page; the drawing stays the size of a card | **Chosen** |
| B: the drawing runs to the edges of the screen | More striking, less like the list a parent came from | Dropped |
| C: one narrow column on all screens | Least work, leaves a desktop mostly empty | Dropped |
| Only the first day as a calendar page, the others as text | Shorter, but the days looked unequal | Dropped |
| Days in two columns, or hours below the calendar page | Fits more, harder to follow in order | Dropped: one day under another, hours beside it |
| Hours in the heavy heading font | Louder than the day | Dropped: Sofia Sans 600, 20 px |
| „11:00 часа“, „11:00ч.“ or no text after the hour | Longer, cramped or bare | Dropped: „11:00 ч.“ |

## Decisions

### Chosen by the owner

1. **Card:** a card colour, `CARD_CORNERS`, the drawing with its card corners at 1.75, the title at 40 px (60 px wide), ages with the person icon, price in the heading font. Long titles are 34 px and 48 px.
2. **Dates block:** `day-sky` with one `5rem` corner. As wide as the screen on a phone, 410 px beside the card on a wide screen, with 36 px between.
3. **A day:** the calendar page is 80 px wide, the hours are centred beside it, 22 px apart. Each hour has a line of 44 px with „В календара“ at its right end, both centred on the same height. A faint line of `ink` at 12% separates the days.
4. **Three days at first**, and „Покажете още 3 дни“.
5. **A fixed card colour for each event**, which can differ from its card in the list.
6. **Notices:** "cancelled" above everything; the warning about an unchecked event just above the dates; an event that is over shows its last date as a calendar page under „Няма предстоящи дати“.

### Proposed

7. **Folding with `<details>`.** It works without scripts and with a keyboard, and browsers open it when somebody searches in the page. Once open, its text becomes „Покажете по-малко дни“. In the mockup it disappears, but then a keyboard user loses their place. *Instead of* a button, which needs scripts.
8. **All days are open where `isPreview` is set.** Somebody who checks an event must not miss a date.
9. **The colour follows from the ID**, with the same rule as the drawing (`drawingNumber()`), from the four card colours that go on cream: `CARD_COLOURS.cream` in `app/domain/list-colours.ts`. Four colours and three drawings share no divisor, so all pairs occur. Without an ID it is the first colour. `drawingOf` serves the colour too, and gets a name that fits both.
10. **Wide from `68rem` (1088 px)**, where the home page gets three columns. Below that, one column of at most `36rem`. The breakpoint is in `rem`, so a reader with larger text gets one column. The three pages for checking stay in one column at every width.
11. **Order in the page:** card, dates with place and organiser, description, share, last check, report. On a wide screen a grid puts the second beside the others. So the order of these parts for reading and for Tab is the same on all screens. Only the organiser's link has another place, see 12.
12. **Two links to the organiser, one displayed.** The one for phones is the last thing on the page, because `sticky` ends where its container ends; the one for wide screens is in the dates block. `display: none` hides the other from everybody, also from screen readers. *Instead of* one link moved by a grid, which can't stand inside the block and be the last on the page.
13. **`CalendarPage` gets a small size and its heading level.** The text stays that of `formatDay()`, as an `h3`. With a year the number is smaller, so all have one height.
14. **The header is wide only above a loaded event.** `SiteHeader` gets a property, set in `app/root.tsx`. Above an error page it stays narrow, like the error itself.
15. **A narrow line wraps.** Where an hour with its end and „В календара“ don't fit, the link goes below the hour, still at the right.
16. **The calendar link's name** is „В календара: “ with the day and the start. It begins with the words that are seen, so that voice control finds it. `formatAddToCalendarAt()` and `texts.addToCalendar` are removed if nothing else uses them.

**No ADR** is needed: nothing here is hard to reverse.

**Tests:** Vitest for the colour rule, the texts and the HTML; Playwright for layout, folding and focus. No new tools. Every pair of text and background is already in `tests/colours.test.ts`, except those that building shows to be new.

**Personal data:** none is stored or newly shown. The sender's email stays outside the event view on the pages for checking.

## Risks / Trade-offs

- [A parent misses a date that is folded] → the button says how many more days there are, and three days are always open.
- [The organiser's button covers the button for more days or a calendar link that has the focus] → the scroll margin of links and buttons is extended to `summary`; a browser test covers it.
- [Going back to the list loses the place] → the event page's code for this doesn't change; `event-list-return.spec.ts` covers it.
- [The pages for checking look mixed until slices 16 and 17] → accepted by the owner; screenshots of all three in this change.
- [320 px and larger text weren't in the mockup] → screenshots at 320 px and a browser test.

## Migration Plan

Nothing to migrate: no stored data changes. To go back, revert the merge.

## Decisions made while building

| What | Why | If it is wrong |
|---|---|---|
| A title is "long" from 41 characters | The plan gives the two sizes but not the limit. At 40 characters the larger size fills about three lines on a phone | Change `LONG_TITLE` in `event-details.tsx` |
| Where an event is checked, the organiser's link stays a plain link below the description | A second red button would compete with „Изпратете събитието“ and „Публикувайте събитието“ | Give it the button's classes |
| The heading for screen readers above place and organiser no longer names the price | The price moved to the card | One text in `bg.ts` |
| On a wide screen the last check and the report link stand beside the share button, whose place is kept free without scripts | As in the mockup, and nothing moves when the button appears | Remove the classes in `WIDE.end` |
| "Page is opened again" is tested in the browser and not in `tests/event-page.test.ts` | Only a browser can open the days first | Nothing: the page without scripts is checked there too |
| Five days in view is also tested on the admin's page of an event | The spec names it, the task didn't | Nothing |
| The spec said that the reading order is the same on phones and wide screens. It now says where the organiser's link differs | The review found that it contradicted decision 12: two links, one displayed | Nothing in the code: only the text changed |

No existing assertion changed beyond the table in `proposal.md`.
