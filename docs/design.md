# Design: how the site looks

Read this before you build or change a page. The values live in the code, mostly in [`app/app.css`](../app/app.css). If this file and the code disagree, the code is right: fix this file.

## The idea

Playful but professional: soft solid colours, big cards with one large rounded corner, and our own drawings instead of photos. The content stays first: it is read on a phone, and it works without scripts.

All pages for visitors and organisers show the whole style. The admin's pages are plainer: the same colours, headings and widths, but no drawings, except that of an event being checked. The terms, the privacy notice and the error pages are plain text in one column (`max-w-xl`).

## Colours

Use them by name (`bg-cream`, `text-muted`), never as a value in a component. The emails don't use them.

| Name | Role |
|---|---|
| `cream` | the page |
| `ink` | text, the dark buttons for sending an event and for opening the filters, the loading bar, the border of the notice over the list, faint dividers, ticks |
| `muted` | less important text |
| `action` | main buttons, the site's name, the strip of calendar pages, the focus outline, the numbers of a form's parts and of what waits for the admin, the star, mistakes, borders of warnings |
| `line` | quiet borders and dividers |
| `sky` | the header, and the opening of a page |
| `choice` | behind a choice that isn't chosen, secondary buttons and shortcuts |
| `field` | behind fields |
| `field-line`, `field-edge` | the light border of a field, and the stronger line below it |
| `footer` | the footer |
| `calendar-ring` | the rings of calendar pages |
| `tile-sun`, `tile-mint`, `tile-peach`, `tile-blue` | behind drawings; `tile-sun` also marks what is chosen or needs an answer, the warning before an account is deleted, and the “published” badge of an organiser's event |

White is for boxes, never for fields. A confirmation is always `card-green`.

Cards and days take turns with six card colours and three day colours. They go by the place in the list and **mean nothing**: a colour per category would give a day of puppet shows one colour. Each day colour has its own card colours, without those too close to it ([`app/domain/list-colours.ts`](../app/domain/list-colours.ts)):

| Day background | Cards on it, in turn |
|---|---|
| `day-sky` | `card-rose`, `card-yellow`, `card-lilac`, `card-peach`, `card-green` |
| `day-cream` | `card-blue`, `card-rose`, `card-green`, `card-lilac` |
| `day-pink` | `card-yellow`, `card-green`, `card-blue`, `card-lilac` |

The cards of an organiser's own events stand on `cream` too and take turns with the colours for `day-cream`.

On its own page an event's card stands on `cream`. There its colour follows from the event's ID, like its drawing (`eventColour()` in the same file), so it can differ from the card in the list. Without an ID, as in a preview, it is the first of the four that go on `day-cream`.

### Text and background

| Text | Allowed on |
|---|---|
| `ink`, `muted` | `cream`, white, `tile-sun`, `sky`, `field`, `choice`, every `card-*` and `day-*` |
| `action` | `cream`, white, `tile-sun`, `sky` |
| white | `action`, `ink`, `footer` |

No test checks these pairs. When you change a colour in `app/app.css` or add a pair, check its contrast yourself: at least 4.5 to 1 for text and 3 to 1 for the focus outline. `tile-mint`, `tile-peach` and `tile-blue` are only for drawings: put no text on them.

The pairs of fields, choices and secondary buttons:

| Pair | Contrast |
|---|---|
| `ink` on `field` | 13.36 |
| `muted` on `field`, for an example in an empty field | 6.28 |
| `ink` on `choice` | 11.98 |
| `ink` on `tile-sun`, for what is chosen | 11.50 |
| `field-edge` beside `field` | 3.07 |
| `field-edge` beside `cream`, and beside white in the filters | 3.22 and 3.28 |

`field-line` alone has only 1.89 beside `field`, so a field needs its line below. `choice` differs from `cream`, white and the `day-*` colours by only 1.09 to 1.19: a button is recognised by its shape and its bold text, and a choice by its shape and its place under a heading. It can't be told from `sky` (1.00) and hardly from `tile-sun` (1.04) and the `card-*` colours: put no beige button or choice there.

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
| Card (`CARD_CORNERS` in `event-card.tsx`), also on the event's page and as a confirmation | `1.375rem` | `4.75rem` |
| Picture on a card, also on a confirmation | `0.8125rem` | `3.875rem` |
| A day's background, the dates on an event's page, and the opening of a page | square | `5rem` |
| The dates beside the card, on a wide screen | `1.375rem` | `5rem` |
| Small card of an organiser's own event | `1.375rem` | `3.75rem` |
| Its drawing | `0.8125rem` | `2.25rem` |
| Calendar page | `rounded-xl` | `2.125rem` |
| Small calendar page | `0.5625rem` | `1.5rem` |
| Button for sending an event, on the home page | `0.625rem` | `1.375rem` |
| Number of a form's part, and of what waits | `0.5625rem` | `1rem` |

Ordinary boxes, buttons and fields stay `rounded-2xl`, and shortcuts and choices are pills (`rounded-full`). The filter panel and its button are `rounded-3xl`, and the status badge of an organiser's event is `rounded-xl`. If everything had the large corner, it would no longer mark anything.

## Buttons, fields and boxes

What the pages have today. Use the same on the next ones.

| What | Classes | See |
|---|---|---|
| Primary button | `rounded-2xl bg-action px-4 py-3 text-center font-bold text-white` | `MAIN_BUTTON` in `buttons.ts` |
| Secondary button | `rounded-2xl border border-transparent bg-choice px-4 py-3 text-center font-bold` | `OTHER_BUTTON` in `buttons.ts` |
| Field | `min-h-11 rounded-2xl border border-b-2 border-field-line border-b-field-edge bg-field`; label above in bold, a hint in `muted` | `fieldLook()` and `FormField` in `form-field.tsx` |
| Field with a mistake | `border-2 border-action` on `bg-field`, and above it what to do, bold in `action` | the same |
| Choice of one | `min-h-11 rounded-full border border-transparent bg-choice px-4 py-2`; chosen: `bg-tile-sun`, bold and with a tick | `choice-group.tsx` |
| Choice of several, or a single tick box | the same, with the browser's own tick box in view | `tickBoxLook()` and `TICK_BOX` in `form-field.tsx` |
| Shortcut | as a choice of one, in the heading font | `event-filters.tsx` |
| White box | `rounded-2xl border border-line bg-white` | `ITEM` in `admin.tsx` |
| Notice or warning | `rounded-2xl border-2 border-action bg-white p-4` | `notice.tsx` |
| Box that asks for a check or a decision, or warns before one | `rounded-2xl bg-tile-sun p-4` | `submission-preview.tsx` |
| Link | `underline`; on a line of its own `inline-block py-2` | `privacy.tsx` |

The transparent borders appear in the high contrast mode of Windows, which removes backgrounds. Don't leave them out. The filters are a beige button (`bg-choice`) while closed and a white box while open. The notice that the list may be out of date lies over the cards, so it alone has a border in `ink`.

Buttons that wait for an answer are dimmed (`disabled:opacity-60`). For touch, fields and labels with a tick box are at least `min-h-11` (44 px), and buttons get their height from `py-3`.

## Forms

**What is required** has a star in `action` after its label, explained once at the top: „Полетата със * са задължителни.“ What is optional has no mark. The star is hidden from screen readers, which hear "required" from `aria-required` instead. Don't use the native `required`. This needs `withStar` on `FormField`; without it the label says „(по избор)“, as on the admin's pages, which have no required fields.

**The opening** ([`page-opening.tsx`](../app/components/page-opening.tsx)) goes on from the header in `sky`, with the page's name, what it is for and, above a form with required fields, the star. The other pages of an account and the admin's page have it too.

**Parts** ([`form-part.tsx`](../app/components/form-part.tsx)) divide a long form, such as the one for an event. Each has a large heading and a number, white on `action` in a square of 36 px. The number is decoration and hidden from screen readers. A line of 1 px in `ink` at 25% stands between two parts, and a fainter one at 10% between two dates. A short form, such as the one for a report, has no parts.

**On a wide screen** (from `68rem`) the names of the parts stand left of their fields, in columns of 300 and 600 px, and the header lines up with them. The form for a report stays narrow. Sign-in and deleting an account start in line with the header, but are only 600 px wide (`SHORT_FORM` in `page-sides.ts`).

**Choices** of one are radio buttons ([`choice-group.tsx`](../app/components/choice-group.tsx)): all are in view, and the native button lies unseen over its pill, so the keyboard and screen readers work. The pill shows the focus outline. Long names stand one below the other (`isList`).

**The combobox** below the kinds of event ([`kind-choice.tsx`](../app/components/kind-choice.tsx)) is a field with the browser's own list (`datalist`). It is only another way to press the buttons: it shows the same choice, is never sent, and appears only with scripts. Its room is kept until they run, so nothing jumps.

**„От“ and „До“** stand side by side under one name, for ages and for the price. Their mistakes stand above both, because half a phone is too narrow, and so do those of a date. While „Безплатно“ is ticked, both price fields are off and pale (45%).

**All mistakes** are also listed above the form for an event, each with a link to its field.

## Confirmation

After something is sent, [`confirmation.tsx`](../app/components/confirmation.tsx) shows a card in `card-green` with a drawing, a heading of `2.5rem` and what happens next. The ways on stand below it: the most useful one as a primary button, the next as a secondary one, and any other as a link. The drawing is `festival-balloons.svg` after an event, `other-star.svg` after a report, and `other-map.svg` after an account is deleted, where the only way on is a secondary button.

## Calendar page

The heading of each day ([`calendar-page.tsx`](../app/components/calendar-page.tsx)) looks like a page of a tear-off calendar: an `action` strip with the weekday, two rings, a large day number and the month, and the year if it isn't this one. It is still one `h2`, read as „Петък, 25 декември“. Weekends look like other days. All calendar pages are the same height, so going back finds the same place. On wide screens it stays in view while its day scrolls.

On an event's page it is an `h3` in a small size, 80 px wide, with the hours of the day centred beside it.

## The page of an event

[`event-details.tsx`](../app/components/event-details.tsx) shows an event on its own page and wherever it is checked: in the preview, on the page for deciding and on the admin's page of an event.

- **Order:** the card with drawing, title, ages and price; the dates with the place and the organiser on `day-sky`; the description; sharing, the last check and the link for reporting. „Отменено“ stands above everything, and the warning about an event that wasn't checked just above the dates.
- **Title:** `2.5rem`, and `2.125rem` with more than 40 characters. On a wide screen `3.75rem` and `3rem`.
- **Dates:** each hour has a line of 44 px with „В календара“ at its end. Days after the third are in a `details`, so they open without scripts.
- **On a phone** the dates are as wide as the screen, and the organiser's button stays at its bottom.
- **From `68rem`** (1088 px) the dates stand in a column of 410 px beside the card and the description, with the organiser's button in them. The page is as wide as the home page's content, and the header lines up with it (`WIDE_WIDTH` in `page-sides.ts`), as with the form for an event.
- **Where an event is checked** all its days are open. For the admin it has the two columns, below a yellow box over the full width, and the steps stand side by side below it. The preview while sending stays in one column at every width (`isWide`), at the left edge of the form that it belongs to.

## The pages of an organiser and the admin

**Own events** ([`my-events.tsx`](../app/components/my-events.tsx)) are small cards: on a phone a square drawing of 104 px beside title, date and state, and the rest below. From `68rem` two stand in a row, each with a drawing of 150 px and everything else beside it. On its own page an event is a large card, with the steps below it, or beside it from `68rem`.

**States** always have their word. Those that matter most also have a mark: „Публикувано“ a tick on `tile-sun`, „Чака одобрение“ a circle on white, „Отказано“ a cross on white, in `action`. The others are white without a mark.

**Parts** of these pages ([`part.tsx`](../app/components/part.tsx)) have a heading of 30 px and the same line between them as those of a form, none above the first. Stand them in `PARTS`, and with `PARTS_BESIDE` two go side by side on a wide screen.

**What waits** for the admin is counted beside the heading, in the red shape of a form's numbers. Here the number says something, so screen readers hear it. Nothing waiting means no number. What waits comes first; from `68rem` the sources, blocked senders and visit counts go to a second column.

## Cards and columns

- One card under another on a phone. Two in a row from `47.5rem` (760 px). Three from `68rem` (1088 px).
- From `56.25rem` (900 px) the calendar page stands in a column left of the cards.
- Content is at most 1096 px wide ([`page-sides.ts`](../app/components/page-sides.ts)).

Breakpoints are in `rem`, so a reader with larger text gets fewer columns instead of squeezed ones. Order on the screen is the order in the page, row by row.

## Focus outline

`app/app.css` gives everything the same outline: 3 px in `action`. Don't remove it.

- On the dark footer it must be white (`outline-white`): `action` can hardly be seen there.
- A link at the edge of the screen has it inside (`-outline-offset-3`), as in the header.
- A card's title link covers the whole card, so the card shows the outline. In the same way a choice of one shows the outline of its radio button.
- `outline-hidden` elsewhere is only for headings that get the focus from a script.

## Drawings

Each category has three drawings in `app/drawings/`. An event's ID chooses one, so it has the same one on its cards and on its page. Three of them also stand on the confirmations.

**To draw one:**

- An SVG of `160x100`, starting exactly `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"`.
- Flat, soft shapes on a background of its own that fills the picture.
- Shapes only, under 3,000 characters: no text, styles, `id`, links, images or comments.
- Keep heads and what matters about 10 units away from every edge: cards and the event page cut some off.
- Keep the bottom right for background: on a card that corner is rounded by `3.875rem`, on a narrow phone about a quarter of the width.

**To add one:**

1. Save it as `app/drawings/<category>-<name>.svg`.
2. In [`event-picture.tsx`](../app/components/event-picture.tsx), import it and add it to the table, with the `tile-*` colour closest to its background. That colour shows while it loads, or if it can't.
3. No test counts the drawings or checks their contents, so check the list above yourself.

Another number or order of drawings gives **existing events other drawings**, so don't reorder without a reason. Pictures are decoration (`alt=""`): what matters is in the text.

## The scene

`app/scene/sofia.svg` is Sofia with Vitosha, under the headline of the home page. It is far wider than any screen, which shows its middle: draw what matters there. It isn't a card drawing, so it has its own folder. It holds shapes only, under 4,000 characters; no test checks this. The foot of the home page repeats the outline of Vitosha ([`home-foot.tsx`](../app/components/home-foot.tsx)).

## Avoid

- **All capitals:** Bulgarian is harder to read that way.
- **Dots between details** („18:00 · 5+“): use lines, space and the small icons of `fact-icon.tsx`.
- **Colour that carries meaning:** some readers don't see it. What is chosen also has a tick, and is bold.
- **Photos without permission:** see [`constitution.md`](../constitution.md).
- **Stronger colours:** the owner chose soft ones.
- **Equal corners on a card or a day:** keep the one large corner where the table has it.
- **Scripts for layout:** pages are drawn on the server and must not jump.
- **Movement:** no animations or sliding lists.
