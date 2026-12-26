# Proposal: redesign-account-pages

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 3. The roadmap estimated 2, but the drawings on „Моите събития“ need the kind of each event, which the database function `my_events()` doesn't return. A migration adds it. Everything else is look and layout.
- **Roadmap slice:** 17, `redesign-account-pages`, the last one of the new look.
- **Agreement:** on 2026-12-26 the owner agreed to four points about the scope, was happy with the mockup (`mockup.html` in this folder), and approved the plan in advance. The migration was found while the plan was written, so the owner hasn't seen it. It goes first under "Please check" in the pull request.

## Why

Visitors see the new look everywhere, but organisers and the admin still get plain, narrow columns. These pages should look like the rest of the site, use a wide screen, and show at a glance how an event stands and what waits for the admin.

## What Changes

- **„Моите събития“:** each event is a coloured card with its small drawing, its date and a clear state. Two cards stand side by side on a wide screen.
- **States** have a mark beside the word: „Публикувано“ yellow with a tick, „Чака одобрение“ white with a circle, „Отказано“ white with a red cross and red text. The others are plain white.
- **One's own event:** a card with the drawing, and what the organiser can do below it, or beside it on a wide screen.
- **Sign-in and deleting the account** get the blue opening. The required field has the red star, with its explanation, instead of „(задължително)“. What will be deleted stands in a yellow box. „Профилът е изтрит“ is a card with a drawing, like the other confirmations.
- **The admin's page** gets the opening, two columns on a wide screen, and a red number beside „Чакат решение“ and „Съобщения за грешки“. It has no drawings.
- **Deciding on a sent event, and the admin's page for an event:** on a wide screen the event has two columns, as on its public page, and the steps stand side by side below it.

### Not in this change

- What the pages do, their addresses, who may open them, and the texts, except for the star.
- The form for changing an event (slice 16), the emails, and the preview while sending an event.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `organiser-accounts`: own events are shown with their drawing and marked state, and how the required field is marked at sign-in.
- `admin-controls`: the overview says how many events and reports wait.

## Impact

- **Database:** one migration makes `my_events()` anew with one more column, `category`. It keeps its rules and rights. The change is additive: the only caller is this site, and its old version ignores the column. No stored data changes.
- **Code:** `app/components/` (`my-events`, `my-event`, `sign-in`, `admin`, `admin-event`, `event-review`, `event-details`, `form-opening`, `part`), the routes `delete-account` and `account-deleted`, `app/root.tsx`, `app/lib/organiser-account.server.ts`, `app/domain/my-event.ts`, `app/lib/database.types.ts`.
- **Documents:** `docs/design.md`, and `docs/architecture.md` where it names what changes.
- **Dependencies:** none.
- **Specs:** all behaviour touched has a living spec, so no baseline is needed.

### Existing tests that have to change

| Test | Today | Afterwards |
|---|---|---|
| `tests/browser/organiser-account.spec.ts`, `my-event.spec.ts`, `admin.spec.ts`, how the field at sign-in is found | „Имейл (задължително)“ | the text field „Имейл“ |
| `tests/db/organiser-accounts.test.ts`, exactly which columns `my_events()` gives | without `category` | with it |

Any other existing assertion that would have to change is a question for the owner, unless the approved spec clearly contradicts it.

## Manual checks before merge

- Sign in on a real phone, and look at „Моите събития“ and one event.
- Look at the admin's page and a sent event on a desktop.

These need organiser accounts, which are off online. Locally they work with `npm run dev`.

## Open questions

None that block the work.
