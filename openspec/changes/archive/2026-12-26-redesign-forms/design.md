# Design: redesign-forms

## Context

See `proposal.md` for why. `SubmissionFormView` in `submission-form.tsx` is used by the routes for sending and for changing an event. `FormField` in `form-field.tsx` draws label, hint, mistake and control, also on the pages of slice 17. The forms work without scripts: the server renders what was typed, and `autofocus` moves the focus. `mockup.html` is the look to build; `docs/design.md` has the rules.

## Goals / Non-Goals

**Goals:** the new look with the same fields, names, values, steps, history and focus.

**Non-goals:** a form in several steps, checks while typing, and any change on the server.

## Approaches

| Approach | Gives | Costs |
|---|---|---|
| **A. One page in sections (chosen by the owner)** | overview, all steps stay | a long page on a phone, as today |
| B. One card for the whole form | the smallest change | still one long column without overview |
| C. Several steps | short screens | new states for Back, reload and mistakes, also without scripts |

## Decisions

### Chosen by the owner

1. Approach A with five sections, separated by a thin, soft line, each with a number in a small `action` square. Coloured cards, a line without numbers and white boxes were rejected.
2. A star marks a required field.
3. Ages and price as „От“ and „До“ side by side.
4. On a wide screen names left, fields right; the report form stays narrow.
5. Confirmation pages are a card with a drawing and buttons.
6. Mistakes are handled as today.
7. Kind of event: buttons and a combobox together. Only buttons, only a combobox and a list were the alternatives.
8. „Безплатно“ is below the price, isn't ticked at first and greys out the price fields when ticked. Ticked at first was rejected: whoever skips the price would publish a paid event as free, against `constitution.md` section 1.
9. Fields: beige, chosen from eight pale colours. Choices: pale pills, yellow with a tick when chosen, chosen over circles, dark pills and small pictures.

### Proposed

10. **Star:** `aria-hidden`, in `action`, and `aria-required` on the control or on the group of radio buttons. Native `required` isn't used, because some screen readers then call an untouched field invalid. Optional fields have no mark. The explanation is above the first field, so it is read first. `FormField` gets a property for the star; without it the words stay, so slice 17's pages don't change here.
11. **Dates:** only the first date has stars, because only it is needed. The white box around each date goes; a line fainter than the one between sections divides them.
12. **Radio buttons,** also for the reason of a report: real `input type="radio"` in a `fieldset` with `role="radiogroup"`, `aria-required`, `aria-invalid` and `aria-describedby`. The first one has the ID that the list of mistakes leads to (`fieldId("category")`, `KIND_ID`), so links, focus after an answer and `autofocus` work as before. Without a choice the browser doesn't send the field; `readSubmissionForm` and the route for reports already read that as empty.
13. **Combobox:** the browser's own, an `input` with a `datalist`, so no dependency and no keyboard handling of our own. It is an aid to the radio buttons, which stay the only thing that is sent: it has no `name` and appears only when scripts run (`useScriptsRun`). A button writes its name into the field. Writing a whole name, with capitals or without, chooses its button; anything else leaves no button chosen. If the text matches none when the field is left, it stays, and below it stands „Няма такъв вид. Изберете от списъка или „Друго“.“ Its label for screen readers is „Напишете вида“.
14. **Free:** with scripts, both price fields are `disabled` while „Безплатно“ is ticked, so a price typed before isn't sent; it is there again when the tick is removed. Without scripts they stay usable and look so, and a price together with „Безплатно“ is refused and explained as today. The server's rule doesn't change.
15. **„От“ and „До“** are in a `fieldset` whose `legend` is „Възраст“ or „Цена в евро“, so screen readers say what they belong to.
16. **Section:** a `section` with an `h2`. The number is decoration and `aria-hidden`: 36 px, white on `action`. The line is 1 px of `ink` at 25%. The dates' own `legend` becomes the heading, and each date keeps its `fieldset`.
17. **Wide screens:** from `68rem`, as on the event's page. The header lines up with the form, so `isAboveEvent` becomes a name that fits both. The preview, on the same address, stays one column and starts at the same left edge.
18. **Report form:** the same opening and fields. It is one short part, so it has no number and no line. The request not to write personal data is the hint of the text field, so it is read where it matters.
19. **Confirmation:** one component for both pages, in `card-green` with `CARD_CORNERS`, with `festival-balloons.svg` after an event and `other-star.svg` after a report. The drawings are decoration and have no text for screen readers. The heading still gets the focus.
20. **Border:** the owner chose the colour and didn't name the border, so it is the recommended one: 1 px `#c2b4a8` and 2 px `#a08a79` below. The line below has a contrast of 3.07 with the field and 3.22 with the page, as WCAG 2.2 AA asks for the edge of a field; the light border alone would have about 1.9.
21. **Colours** become tokens in `app/app.css`: `field` `#fbf7f1`, `field-line` `#c2b4a8`, `field-edge` `#a08a79`, `choice` `#f3eadf`. The pairs of text on `field` and `choice` go into the table in `docs/design.md`. A field with a mistake keeps its red border, with `field` behind it.
22. **Choices without a frame:** the native control stays in the page, only not visible, so keyboard and screen readers work. The pill shows the focus outline. A tick and bold text mark the choice, so it doesn't depend on colour. A transparent border appears in the high contrast mode of Windows. „Безплатно“ and the filters that allow several choices keep a visible tick box in the pill, because more than one can be ticked.
23. **The whole site at once:** one look for a field everywhere, because `FormField` is shared and two looks would stand side by side until slice 17. It is a task of its own and can be left out.
24. **Shared classes first (chosen by the owner while building):** task 1.7 puts the classes of buttons, the section with a heading and the notice in one place before 1.4 and 1.6 change them, so no copy is missed.

## Personal data

None is added. The form asks for the sender's email as before and shows it only to the sender, in the form and the preview. Reports ask for no name or address.

## Tests

With the existing Vitest and Playwright, as `## Test budget` in `AGENTS.md` says: one test for each main behaviour, none for colours, sizes or widths. The browser tests of both flows are adapted, not multiplied. The look is compared with the mockup in screenshots at 320, 390 and 1280 pixels, with all mistakes and ten dates.

## Risks / Trade-offs

- A star says less than a word → it is explained at the top, and screen readers hear "required".
- The kind can be chosen in two ways → they always show the same choice, and only one is sent.
- The list of a `datalist` looks as each browser draws it, and a few browsers show none → the buttons are always there.
- A chosen radio button can't be taken back → both choices are required, so nobody needs to.
- `FormField` is shared → the words stay by default, and the tests of sign-in and of deciding on an event still look for them.
- Rollback: revert the merge; no data or addresses change.

## Decisions made while building

- **The combobox has its room from the first render,** invisible until scripts run and gone without them, because pages must not jump. If wrong: a small gap for a moment.
- **Its example is „Театър“, not „Теа“ as in the mockup:** a part of a name chooses nothing. If wrong: one text to change. At 320 px its end is cut off.
- **„Филтри“ on the home page stays dark:** it is the way to all filters, and in beige it looked like the shortcuts beside it. If wrong: one line of classes.
- **Mistakes of ages and prices stand above the pair,** as those of dates, because half a phone's width is too narrow. In the list at the top „Безплатно“ comes after the prices now, as on the page.
- **A link from the list of mistakes to a price that „Безплатно“ has switched off leads to „Безплатно“,** because a field that is off can't take the focus.
- **A price typed before ticking „Безплатно“ is gone after the preview and back,** because it isn't sent (decision 14). If wrong: it needs a second way to carry it.
- **Texts changed with the mockup:** a hint for the place, a shorter hint for the price, and the texts of the report form, which no longer begins with „Кажете ни какво не е вярно“.
- **`Part` got a flag for the admin's page,** which sets the space above and the ID that links lead to; the other places have neither.
- **The notice that the list may be out of date keeps its dark border:** it is a white box that floats over cards.
- **Prices that were already filled in stay in their fields while „Безплатно“ is ticked,** also after an answer such as one more date, as the spec asks. Only going to the preview and back loses them.
