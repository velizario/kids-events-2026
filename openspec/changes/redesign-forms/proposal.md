# Proposal: redesign-forms

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 2. It changes how two public forms and their confirmation pages look and how a choice is made. It doesn't touch the database, sign-in, access rules, or what is asked, checked, stored and emailed.
- **Roadmap slice:** 16, `redesign-forms`.
- **Agreement:** the owner chose one page with sections, answered seven questions, and then chose the separators, the kind of event, the price, the buttons and the beige fields from further mockups, all on 2026-12-25. The result is `mockup.html` in this folder. What the owner didn't choose is marked **proposed** in `design.md`.

## Why

The home page and the event's page have the new look, but whoever sends an event or reports a mistake lands on a long, plain column of fields. The form should look like the rest of the site, be easier to survey, and show at a glance what must be filled in.

## What Changes

- **Sections:** the form for an event is still one page, now in five parts with a number and a large heading: „Събитието“, „Дати и часове“, „Къде“, „За кого и на каква цена“, „Кой организира“. A thin, soft line separates them.
- **Required fields** have a star, explained at the top: „Полетата със * са задължителни.“ It replaces „(задължително)“ and „(по избор)“. Screen readers hear "required" and not the star.
- **Kind of event:** all seven kinds are buttons in view, and one tap chooses. Below them is a combobox, a field in which one can write or pick from a list. Both set the same choice. A kind of one's own can't be sent.
- **Reason for a report:** all five reasons are buttons in view, instead of a list that opens (**proposed**).
- **Ages and price:** „От“ and „До“ side by side, under „Възраст“ and „Цена в евро“. „Безплатно“ stands below the price and isn't ticked at first. Ticking it greys out both price fields.
- **Fields** are pale beige with rounded corners, a light border and a stronger line below, instead of white with a dark border.
- **Choices** are pale beige pills without a border or circle. The chosen one is yellow with a tick. Secondary buttons are pale beige without a border too.
- **The whole site gets these fields, choices and secondary buttons (proposed):** also the filters on the home page, the event's page, sign-in, and the pages of organisers and the admin. Only their look changes.
- **Wide screens:** the names of the sections stand left of their fields, in line with the header. The report form stays one narrow column.
- **Confirmation pages:** a card with a drawing, then buttons. After an event: „Изпратете друго събитие“ and „Към всички събития“, and a link to „Моите събития“ where accounts exist. After a report: „Обратно към събитието“ and „Към всички събития“.
- **Mistakes** are handled as today: listed at the top with links, explained at each field, and nothing typed is lost.
- **Changing an own event** uses the same form, so it gets the same look.
- **Preview:** its box and buttons are matched to the new style. The event in it stays as it is.

### Not in this change

- The layout and texts of sign-in, the pages of organisers and the admin, and the page for deciding on an event (slice 17). They keep „(задължително)“ and „(по избор)“.
- What is asked, the limits, the texts of today's mistakes, the emails.
- Kinds of event beyond the seven.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `event-submission`: how required fields are marked, the parts of the form, choosing the kind, how „Безплатно“ and the price fields go together, and where the confirmation leads.
- `event-reports`: all reasons in view, and the required choice marked.

## Impact

- **Code:** `app/components/submission-form.tsx`, `submission-dates.tsx`, `submission-preview.tsx`, `form-field.tsx`, `report-form.tsx`, `site-header.tsx`, `page-sides.ts`, new small components for a section, a group of choices, the combobox and a confirmation; `app/root.tsx`; `app/routes/event-sent.tsx`, `report-sent.tsx`; texts in `app/texts/bg.ts` and `report-bg.ts`; colours in `app/app.css`. For the look on the whole site also `event-filters.tsx`, `event-dates.tsx`, `event-list-end.tsx`, `list-refresh.tsx`, `share-event.tsx`, `sign-in.tsx`, `my-event.tsx`, `my-events.tsx`, `event-review.tsx` and `admin.tsx`.
- **Refactor on the way:** one place for the classes of buttons, for the section with a heading and for the notice, also in `delete-account.tsx` and `event-details.tsx`. Nothing visible changes by it.
- **Documents:** `docs/design.md`, `docs/architecture.md`.
- **Interfaces, database, dependencies:** none change. The names and values of the fields stay, so a form that is open during the deployment still works.
- **Specs:** all code touched has a living spec, so no baseline is needed.

### Existing tests that have to change

Approving this plan approves exactly these. They check the same behaviour afterwards:

| Test | Today | Afterwards |
|---|---|---|
| `tests/browser/submit-event.spec.ts`, how fields are found | „Заглавие (задължително)“ and the like; „Най-малка възраст“ | by role and name without the words; „От“ in the group „Възраст“ |
| `tests/browser/submit-event.spec.ts`, kind of event | chosen in and read from a list | chosen as and read from a radio button |
| `tests/browser/my-event.spec.ts`, `changeTheVenue()` | „Заглавие (задължително)“, „Място (задължително)“ | the same fields without the words |
| `tests/browser/report-event.spec.ts`, reason | a list has the focus, the mistake and the choice | the first radio button has the focus, its group has the mistake |
| `tests/submit-event.test.ts` `carried()` and `tests/change-event.test.ts` `fieldsOf()` | read lists, text fields and tick boxes | also skip radio buttons that aren't chosen |
| `tests/submit-event.test.ts` and `tests/change-event.test.ts`, where these helpers' results are compared for an event without a kind | `category` is empty | `category` isn't sent, only if such a comparison exists |
| `tests/report-event.test.ts`, "it asks for no address" | the controls are `kind`, `message` | the same names, with `kind` once for each reason |
| `tests/report-event.test.ts`, "Nothing chosen, or too long" | the kept reason is the selected option | it is the checked radio button |

Any other existing assertion that would have to change is a question for the owner.

## Manual checks before merge

- Fill in both forms on a real phone, and look at the form for an event on a desktop.
- Listen to one section with a screen reader: name, "required", the group of a choice, and a mistake.
- Compare with `mockup.html`, and look at the filters on the home page and at sign-in.

## Open questions

None that block the work.
