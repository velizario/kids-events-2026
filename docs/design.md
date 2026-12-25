# Design: how the site looks

Read this before you build or change a page. The values live in the code, mostly in [`app/app.css`](../app/app.css). If this file and the code disagree, the code is right: fix this file.

## The idea

Playful but professional: soft solid colours, big cards with one large rounded corner, and our own drawings instead of photos. The content stays first: it is read on a phone, and it works without scripts.

The home page and the page of an event show the whole style. The other pages have the colours, the fonts and the header, but not their own layouts yet: they are one column (`max-w-xl`).

## Colours

Use them by name (`bg-cream`, `text-muted`), never as a value in a component. The emails don't use them.

| Name | Role |
|---|---|
| `cream` | the page |
| `ink` | text, dark buttons, borders of controls |
| `muted` | less important text |
| `action` | main buttons, the site's name, the strip of calendar pages, the focus outline, mistakes, borders of warnings |
| `line` | quiet borders and dividers |
| `sky` | the header and the opening of the home page |
| `footer` | the footer |
| `calendar-ring` | the rings of calendar pages |
| `tile-sun`, `tile-mint`, `tile-peach`, `tile-blue` | behind drawings; `tile-sun` also marks what is chosen or needs an answer, and the “published” badge of an organiser's event |

White is for boxes and form fields.

Cards and days take turns with six card colours and three day colours. They go by the place in the list and **mean nothing**: a colour per category would give a day of puppet shows one colour. Each day colour has its own card colours, without those too close to it ([`app/domain/list-colours.ts`](../app/domain/list-colours.ts)):

| Day background | Cards on it, in turn |
|---|---|
| `day-sky` | `card-rose`, `card-yellow`, `card-lilac`, `card-peach`, `card-green` |
| `day-cream` | `card-blue`, `card-rose`, `card-green`, `card-lilac` |
| `day-pink` | `card-yellow`, `card-green`, `card-blue`, `card-lilac` |

On its own page an event's card stands on `cream`. There its colour follows from the event's ID, like its drawing (`eventColour()` in the same file), so it can differ from the card in the list. Without an ID, as in a preview, it is the first of the four that go on `day-cream`.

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

`h1` to `h3` get the heading font by themselves, at `1.375rem` without a size class. It looks small, so inside them the size classes mean **larger** sizes than in text: `text-lg` is `1.5rem`, `text-xl` `1.75rem`, `text-2xl` `2rem` and `text-3xl` `2.5rem`. `font-bold` on them changes nothing you can see, because the font has one weight. Above `text-3xl`, give an explicit size such as `text-[4rem]`: `text-4xl` would be smaller.

Outside headings, write `font-heading font-black` together. There is only the one weight, and the browser is told not to fake others.

## The one large corner

The bottom right corner is much larger than the other three. It is the mark of the site.

| What | Other corners | Bottom right |
|---|---|---|
| Card (`CARD_CORNERS` in `event-card.tsx`), also on the event's page | `1.375rem` | `4.75rem` |
| Picture on a card | `0.8125rem` | `3.875rem` |
| A day's background, and the dates on an event's page | square | `5rem` |
| The dates beside the card, on a wide screen | `1.375rem` | `5rem` |
| Calendar page | `rounded-xl` | `2.125rem` |
| Small calendar page | `0.5625rem` | `1.5rem` |
| Button for sending an event, on the home page | `0.625rem` | `1.375rem` |

Ordinary boxes and buttons stay `rounded-2xl`, and shortcuts are pills (`rounded-full`). The filter panel and its button are `rounded-3xl`, and the status badge of an organiser's event is `rounded-xl`. If everything had the large corner, it would no longer mark anything.

## Buttons, fields and boxes

What the pages have today. Use the same on the next ones.

| What | Classes | See |
|---|---|---|
| Primary button | `rounded-2xl bg-action px-4 py-3 text-center font-bold text-white` | `MAIN_BUTTON` in `admin.tsx` |
| Secondary button | `rounded-2xl border border-ink bg-white px-4 py-3 text-center font-bold` | `OTHER_BUTTON` in `admin.tsx` |
| Field | `min-h-11 rounded-2xl border border-ink bg-white`; label above in bold, then „задължително“ or „по избор“, a hint in `muted` | `form-field.tsx` |
| Field with a mistake | `border-2 border-action`, and above it what to do, bold in `action` | `form-field.tsx` |
| White box | `rounded-2xl border border-line bg-white` | `my-events.tsx` |
| Notice or warning | `rounded-2xl border-2 border-action bg-white p-4` | `notice.tsx` |
| Box that asks for a check or a decision | `rounded-2xl bg-tile-sun p-4` | `submission-preview.tsx` |
| Link | `underline`; on a line of its own `inline-block py-2` | `privacy.tsx` |

Buttons that wait for an answer are dimmed (`disabled:opacity-60`). For touch, fields and labels with a tick box are at least `min-h-11` (44 px), and buttons get their height from `py-3`.

## Calendar page

The heading of each day ([`calendar-page.tsx`](../app/components/calendar-page.tsx)) looks like a page of a tear-off calendar: an `action` strip with the weekday, two rings, a large day number and the month, and the year if it isn't this one. It is still one `h2`, read as „Петък, 25 декември“. Weekends look like other days. All calendar pages are the same height, so going back finds the same place. On wide screens it stays in view while its day scrolls.

On an event's page it is an `h3` in a small size, 80 px wide, with the hours of the day centred beside it.

## The page of an event

[`event-details.tsx`](../app/components/event-details.tsx) shows an event on its own page and wherever it is checked: in the preview, on the page for deciding and on the admin's page of an event.

- **Order:** the card with drawing, title, ages and price; the dates with the place and the organiser on `day-sky`; the description; sharing, the last check and the link for reporting. „Отменено“ stands above everything, and the warning about an event that wasn't checked just above the dates.
- **Title:** `2.5rem`, and `2.125rem` with more than 40 characters. On a wide screen `3.75rem` and `3rem`.
- **Dates:** each hour has a line of 44 px with „В календара“ at its end. Days after the third are in a `details`, so they open without scripts.
- **On a phone** the dates are as wide as the screen, and the organiser's button stays at its bottom.
- **From `68rem`** (1088 px) the dates stand in a column of 410 px beside the card and the description, with the organiser's button in them. The page is as wide as the home page's content, and the header lines up with it (`EVENT_WIDTH` in `page-sides.ts`).
- **Where an event is checked** it stays in one column at every width, with all its days open.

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
- Keep the bottom right for background: on a card that corner is rounded by `3.875rem`, on a narrow phone about a quarter of the width.

**To add one:**

1. Save it as `app/drawings/<category>-<name>.svg`.
2. In [`event-picture.tsx`](../app/components/event-picture.tsx), import it and add it to the table, with the `tile-*` colour closest to its background. That colour shows while it loads, or if it can't.
3. Update the tests that count: `tests/event-picture.test.ts` (three per category, 21 files), `tests/home.test.ts` and `tests/event-page.test.ts` (three different drawings; the second has six IDs that must cover them all) and `tests/built/built-site.test.ts` (22 SVG files: the drawings and the scene).

Another number or order of drawings gives **existing events other drawings**, so don't reorder without a reason. Pictures are decoration (`alt=""`): what matters is in the text.

## The scene

`app/scene/sofia.svg` is Sofia with Vitosha, under the headline of the home page. It is far wider than any screen, which shows its middle: draw what matters there. It isn't a card drawing, so it has its own folder. It holds shapes only, under 4,000 characters (`tests/built/built-site.test.ts`). The foot of the home page repeats the outline of Vitosha ([`home-foot.tsx`](../app/components/home-foot.tsx)).

## Avoid

- **All capitals:** Bulgarian is harder to read that way.
- **Dots between details** („18:00 · 5+“): use lines, space and the small icons of `fact-icon.tsx`. An old one is still shown, on the admin's search results in `admin.tsx` (`redesign-account-pages`, slice 17).
- **Colour that carries meaning:** some readers don't see it. The chosen shortcut also has a tick.
- **Photos without permission:** see [`constitution.md`](../constitution.md).
- **Stronger colours:** the owner chose soft ones.
- **Equal corners on a card or a day:** keep the one large corner where the table has it.
- **Scripts for layout:** pages are drawn on the server and must not jump.
- **Movement:** no animations or sliding lists.
