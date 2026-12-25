# Design: redesign-home-page

## Context

See `proposal.md` for the reasons and `mockup.html` for the look. The mockup is a guide for colours, sizes and drawings, not code to copy.

Today `app/app.css` holds the colours as Tailwind theme values, and every page uses them by name (`bg-cream`, `bg-action`, `text-muted`). So new values reach all pages at once. `EventPicture` shows an emoji on a coloured tile, on cards and on the event page. All pages are one column of `max-w-xl`; there is no shared header.

## Goals / Non-Goals

**Goals:** the home page as in the mockup; the other pages in the same colours and fonts without new layouts; no change to loading, returning to the list, refreshing or filtering.

**Non-Goals:** a component library, a dark theme, animations.

## Approaches compared with the owner

| Approach | Trade-off | Result |
|---|---|---|
| Style of polkatheatre.com: solid colours, one large corner, our own drawings | Needs drawings; no photo permissions | **Chosen**, with much softer colours |
| Style of bilet.bg: posters with text over them, swiping sideways | Depends on posters we may not use; hides events | Tried and dropped by the owner |
| Colour by category | A day of puppet shows would be one colour | Dropped: colours rotate |
| Equal corners, or cards like tickets | Tidier, or more our own | Dropped: one large corner |
| Scenery between days, a big first event, drawings that leave the card | More character, busier | Dropped; only the calendar page was taken, smaller |

The owner also approved the headline, the shortcuts, about three drawings per category, Sofia Sans, the colours, font and header on all pages, and `docs/design.md`.

## Decisions

Those below are **proposed**: details that the owner hasn't seen as choices.

1. **The site's name is the `h1`, the headline is a paragraph.** Search engines and screen readers get "Детски събития в София". „Предстоящи събития“ stays as a heading that only screen readers get, because the focus goes there after filtering and refreshing. *Instead of* the headline as `h1`, which says less and would change more tests.
2. **The calendar page is the day's `h2` itself**, not a picture beside it. Its parts are spans whose text together reads „Петък, 25 декември“, with the comma hidden visually. A function next to `formatDay()` in `app/texts/bg.ts` gives the parts, and `formatDay()` uses it. Weekends look like other days. On wide screens the page stays in view while its day scrolls (`position: sticky`).
3. **Card details stay in one paragraph of spans, not a list.** Lists inside cards would make screen readers announce a list in every item.
4. **Colours by position.** A function in `app/domain/` gives a day's background from its place in the page, and a card's colour from its place in the day. Each background has its own order of card colours that leaves out those too close to it: no peach or yellow on cream, no peach or rose on pink. Loading more only adds at the end, so nothing changes colour. The second list (`unsure`) goes on from the first.
5. **Drawing by the event's ID.** A small function in `app/domain/` picks one of the category's drawings from the ID, the same on the server, in the browser and on the event page. *Instead of* by position, which would differ between card and page. Neighbours can have the same drawing by chance. A preview has no ID and gets the first drawing.
6. **Drawings are SVG files that the build puts under `/assets/`**, shown with `<img alt="">`, a fixed size and `loading="lazy"`; the scene isn't lazy. *Instead of* SVG inside the page: 25 cards would repeat it in every answer. The build must not write small files into the page or the scripts.
7. **Fonts:** Sofia Sans (400 to 700, variable) and Sofia Sans Extra Condensed (900), each as a Cyrillic and a Latin WOFF2, about 91 KB together, with the licence beside them in `app/fonts/`. `font-display: swap`; the Cyrillic heading font is preloaded. *Instead of* the `@fontsource` packages, which would be a new dependency for four files, and Google's own address, which would tell Google about every visitor.
8. **Colour names stay, values change.** `cream`, `ink`, `muted`, `action` and `line` get new values, so 18 pages follow without edits. Headings get the condensed font in the base layer. It is narrower, so their sizes go up.
9. **Header:** a component that `App` in `app/root.tsx` shows above every page except a loaded home page, which has its own larger opening. The error page in `root.tsx` gets it separately, because `App` isn't there then. It holds only the site's name. It is a normal link, so the list opens from its start. The links to the form and for organisers stay on the home page, as today; on a phone the one for organisers is at the foot of the page.
10. **Shortcuts are links** made with `listHref()`, placed after the filter panel. With scripts they first forget the kept list of their address, like the link that clears filters (`useFilterChanges()`). `aria-current="true"` and a tick mark the chosen one. A function in `app/domain/event-filters.ts` holds the three choices.

**Tests:** Vitest for the rules in `app/domain/`, texts, contrast (computed from the values in `app/app.css`) and HTML; Playwright for layout, focus and loading; `tests/built/` for fonts and drawings in the build. No new tools.

**Personal data:** none is stored or shown. Fonts from our own site avoid passing on visitors' addresses.

## Risks / Trade-offs

- [Pale cards fade on a phone in daylight] → card colours that are close to the background are left out; checked on a real phone before the merge.
- [Fonts and drawings slow the first visit] → about 91 KB of fonts, small drawings loaded only when near, all kept by the browser for a year.
- [Text jumps when the font arrives] → a fallback font with adjusted size for headings.
- [The place in the list isn't restored] → pictures and calendar pages have fixed heights, so the page has its full height at the first render; `event-list-return.spec.ts` covers this.
- [Other pages look unbalanced with new fonts] → checked at 320, 390 and 1280 pixels in this change; their layouts follow later.

## Migration Plan

Nothing to migrate. To go back, revert the merge; the database isn't involved.

## Decisions made while building

| What | Why | Cost if wrong |
|---|---|---|
| `muted`, `line` and the `tile-*` colours are our choice | The mockup doesn't fix them; `tests/colours.test.ts` checks the contrast | A few values in `app/app.css` |
| One focus outline (3 px, `action`) for all controls, white on the footer | Browsers' own outline can't be checked against our colours | One CSS rule |
| Size classes inside `h1` to `h3` mean larger sizes | The heading font is narrow and looks small; pages needed no edits | The rules in `app/app.css` |
| All calendar pages have the same height, also with a year | Going back finds the same place in the list | One component |
| Two cards in a row from 760 px, three from 1088 px | Cards stay wide enough for long titles | Two breakpoints |
| The price is always on a line of its own | One place to look for it on every card | One class |
| The event page's picture is taller, on phones too | The wide strip cut the heads off the drawings | One class |
| Pages for the admin, for reviewing and for changes show the event's public drawing | They know the ID. Only the preview of a new event has none (decision 5) | One property |
| The link for organisers is in the opening from 760 px, below that at the foot | No room beside the form's button on a phone | One class |
| Links keep a scroll margin only while the refresh notice shows | Otherwise a focused link scrolled the page while an event loaded | One class |
| 16 px less space above the filters and the first day | The shortcuts pushed the first card down so far that a tap scrolled the page. About 3 px are left at 390 x 844, so more height above the first card needs a check | Spacing |
| Following the chosen shortcut again closes the panel and loads the list anew | The same as applying the same filters in the panel | One function |
| On the pages with the form for an event, and its preview, the site's name opens a new tab. Only screen readers are told so | In the same tab a typed event was lost. The form's other links do the same | One property |

Existing tests changed beyond the proposal's table: the list of the preview's links in `tests/submit-event.test.ts`, counted as one of the "lists of all links of a page". It has one link more, and still asks that every link opens a new tab.

Known and left for later: with text doubled at 320 px, the open filter panel is about 370 px wide. It was so before this change.
