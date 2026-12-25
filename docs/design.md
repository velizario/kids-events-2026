# Design: how the site looks

Read this before you build or change a page. The values live in the code, mostly in [`app/app.css`](../app/app.css). If this file and the code disagree, the code is right: fix this file.

## The idea

Playful but professional: soft solid colours, big cards with one large rounded corner, and our own drawings instead of photos. The content stays first: it is read on a phone, and it works without scripts.

The home page shows the whole style. The other pages have the colours, the fonts and the header, but not their own layouts yet: they are one column (`max-w-xl`).

## Colours

Use them by name (`bg-cream`, `text-muted`), never as a value in a component. The emails don't use them.

| Name | Role |
|---|---|
| `cream` | the page |
| `ink` | text, dark buttons, borders of controls |
| `muted` | less important text |
| `action` | main buttons, the site's name, the strip of calendar pages, the focus outline, mistakes |
| `line` | quiet borders and dividers |
| `sky` | the header and the opening of the home page |
| `footer` | the footer |
| `calendar-ring` | the rings of calendar pages |
| `tile-sun`, `tile-mint`, `tile-peach`, `tile-blue` | behind drawings; `tile-sun` also marks what is chosen or needs an answer |

White is for boxes and form fields.

Cards and days take turns with six card colours and three day colours. They go by the place in the list and **mean nothing**: a colour per category would give a day of puppet shows one colour. Each day colour has its own card colours, without those too close to it ([`app/domain/list-colours.ts`](../app/domain/list-colours.ts)):

| Day background | Cards on it, in turn |
|---|---|
| `day-sky` | `card-rose`, `card-yellow`, `card-lilac`, `card-peach`, `card-green` |
| `day-cream` | `card-blue`, `card-rose`, `card-green`, `card-lilac` |
| `day-pink` | `card-yellow`, `card-green`, `card-blue`, `card-lilac` |

### Text and background

| Text | Allowed on |
|---|---|
| `ink`, `muted` | `cream`, white, `tile-sun`, `sky`, every `card-*` and `day-*` |
| `action` | `cream`, white, `tile-sun`, `sky` |
| white | `action`, `ink`, `footer` |

[`tests/colours.test.ts`](../tests/colours.test.ts) checks these pairs (at least 4.5 to 1) and the focus outline (at least 3 to 1) against the values in `app/app.css`. It only knows the pairs it lists, so add a new pair there first. `tile-mint`, `tile-peach` and `tile-blue` are not checked: put no text on them.

## Fonts

Both come from the site itself (`app/fonts/`, licence beside them), so no other company learns of a visitor.

- **Sofia Sans** (`font-sans`), 400 to 700: all text.
- **Sofia Sans Extra Condensed** (`font-heading`), 900 only: headings, and short large text such as times, prices and the names of shortcuts.

`h1` to `h3` get the heading font by themselves. It looks small, so inside them the size classes `text-lg`, `text-xl`, `text-2xl` and `text-3xl` mean **larger** sizes than in text. Above `text-3xl`, give an explicit size such as `text-[4rem]`: `text-4xl` would be smaller.

Outside headings, write `font-heading font-black` together. There is only the one weight, and the browser is told not to fake others.

## The one large corner

The bottom right corner is much larger than the other three. It is the mark of the site.

| What | Other corners | Bottom right |
|---|---|---|
| Card (`CARD_CORNERS` in `event-card.tsx`) | `1.375rem` | `4.75rem` |
| Picture on a card | `0.8125rem` | `3.875rem` |
| A day's background | square | `5rem` |
| Calendar page | `rounded-xl` | `2.125rem` |
| Button for sending an event, on the home page | `0.625rem` | `1.375rem` |

Ordinary boxes and buttons stay `rounded-2xl`, and shortcuts are pills (`rounded-full`). If everything had the large corner, it would no longer mark anything.

## Calendar page

The heading of each day ([`calendar-page.tsx`](../app/components/calendar-page.tsx)) looks like a page of a tear-off calendar: an `action` strip with the weekday, two rings, a large day number and the month, and the year if it isn't this one. It is still one `h2`, read as „Петък, 25 декември“. Weekends look like other days. All pages are the same height, so going back finds the same place. On wide screens it stays in view while its day scrolls.

## Cards and columns

- One card under another on a phone. Two in a row from `47.5rem` (760 px). Three from `68rem` (1088 px).
- From `56.25rem` (900 px) the calendar page stands in a column left of the cards.
- Content is at most 1096 px wide ([`page-sides.ts`](../app/components/page-sides.ts)).

Breakpoints are in `rem`, so a reader with larger text gets fewer columns instead of squeezed ones. Order on the screen is the order in the page, row by row.

## Focus outline

`app/app.css` gives everything the same outline: 3 px in `action`. Don't remove it.

- On the dark footer it must be white (`outline-white`): `action` can hardly be seen there.
- A link at the edge of the screen has it inside (`-outline-offset-3`), as in the header.
- A card's title link covers the whole card, so the card shows the outline.
- `outline-hidden` elsewhere is only for headings that get the focus from a script.

## Drawings

Each category has three drawings in `app/drawings/`. An event's ID chooses one, so it has the same one on its cards and on its page.

**To draw one:**

- An SVG of `160x100`, starting exactly `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"`.
- Flat, soft shapes on a background of its own that fills the picture.
- Shapes only, under 3,000 characters: no text, styles, `id`, links, images or comments.
- Keep heads and what matters about 10 units away from every edge: cards and the event page cut some off.

**To add one:**

1. Save it as `app/drawings/<category>-<name>.svg`.
2. In [`event-picture.tsx`](../app/components/event-picture.tsx), import it and add it to the table, with the `tile-*` colour closest to its background. That colour shows while it loads, or if it can't.
3. Update the tests that count: `tests/event-picture.test.ts` (three per category, 21 files), `tests/home.test.ts` (three different drawings) and `tests/built/built-site.test.ts` (22 SVG files: the drawings and the scene).

Another number or order of drawings gives **existing events other drawings**, so don't reorder without a reason. Pictures are decoration (`alt=""`): what matters is in the text.

## The scene

`app/scene/sofia.svg` is Sofia with Vitosha, under the headline of the home page. It is far wider than any screen, which shows its middle: draw what matters there. It isn't a card drawing, so it has its own folder. The foot of the home page repeats the outline of Vitosha ([`home-foot.tsx`](../app/components/home-foot.tsx)).

## Avoid

- **All capitals:** Bulgarian is harder to read that way.
- **Dots between details** („18:00 · 5+“): use lines, space and the small icons of `fact-icon.tsx`.
- **Colour that carries meaning:** some readers don't see it. The chosen shortcut also has a tick.
- **Photos without permission:** see [`constitution.md`](../constitution.md).
- **Stronger colours:** the owner chose soft ones.
- **Equal corners on a card or a day:** keep the one large corner where the table has it.
- **Scripts for layout:** pages are drawn on the server and must not jump.
- **Movement:** no animations or sliding lists.
