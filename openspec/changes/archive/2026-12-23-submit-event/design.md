# Design

## Context

See `proposal.md` for the reasons. What shapes the approach:

- `events` and `event_performances` refuse invalid records, hide unpublished ones from the public, and give visitors no right to write. The right to read covers the whole `events` table, so private data needs a table of its own (`supabase/migrations/20261222140000_event_details.sql` says so).
- The site calls the database as an anonymous visitor (`createSupabaseClient()`). It has no privileged key, and shouldn't get one.
- `store_collection()` is the pattern for a guarded write: one `security definer` function, with rights for exactly one role.
- No page of the site handles a POST yet.
- The local database is PostgreSQL 17 with `pg_cron` 1.6.4 available but not switched on (checked 2026-12-23). Supabase documents switching it on in a migration ([Supabase Cron](https://supabase.com/docs/guides/cron/install)).
- PostgreSQL writes a refused row into its own log when a table's constraint fails. Here that row could hold an email.

## Goals / Non-Goals

**Goals:** the sender's email in one place that the public can't reach; the same flow with and without scripts; a pending event that slice 7 can approve by changing one value.

**Non-Goals:** a general form library, a queue, an admin page, limits per sender.

## Decisions

### 1. A sent event is an unpublished event, with its sender beside it
`submit_event()` writes to `events` (`is_published` false, no source) and `event_performances`, and to a new table:

| `event_submissions` | |
|---|---|
| `event_id` | primary key, references `events`, `on delete cascade` |
| `contact_email` | the sender's email |
| `submitted_at` | for the hourly limit |
| `fingerprint` | unique, SHA-256 of everything sent, for repeats |

Row-level security is on without any policy, and all rights are taken from `anon`, `authenticated` and `service_role`. Only the owner, in Supabase's dashboard, sees it.

*Alternative: keep what was sent as JSON until it is approved.* It would need its own copy of every rule for events, and approval would become a second import.

### 2. One database function stores it
`submit_event(submission jsonb) returns text` is `security definer` and may be called only by `anon`.

- It returns `stored`, `repeated` or `too_many`. Anything invalid raises `22023`.
- It takes a lock first, so that parallel calls can't pass the limit. Then it looks for the fingerprint, and only then counts the last hour. So a repeat is recognised even when the limit is reached.
- It refuses unknown keys, so nobody can send `is_published` or `source`.
- It checks everything itself before writing: required details, lengths, the 24 districts, ages, prices, 1 to 10 different finite starts within a year, ends, and the email. **Its messages name the field, never the value,** so that neither PostgreSQL's log nor ours gets personal data. One known exception, accepted by the owner on 2026-12-23: a text with U+0000 or half a character (a lone surrogate) fails while the request is turned into `jsonb`, before the function runs, and PostgreSQL logs the text beside it. The form refuses both, so only someone who goes past the form can cause it, and only with their own text.
- Performances arrive as moments in UTC, exactly as the preview showed them.

The publishable key isn't in the browser, but it isn't a secret either. So the limit and the rules live here, not only in the form.

The districts are written out in the function, not as a rule for the table: existing records and tests use "Център". A database test compares them with `AREA_NAMES`.

*Alternative: give the site a privileged key.* One mistake in the site would then open the whole database.

### 3. The page goes through its steps on the server
`app/routes/submit-event.tsx` has an `action` for POST. A button's `intent` says what to do:

| Intent | Result |
|---|---|
| `add-date` | the form with one more row, up to 10, without checking anything yet |
| `preview` | the preview, or the form with mistakes (422) |
| `edit` | the form with everything filled in |
| `send` | checks again and stores; then 303 to `/submit-event/sent`, or the form with 422, 429 or 503 |

- The form always carries all values; the preview has them in hidden fields. Nothing is kept on the server or in the browser between steps.
- React Router's `<Form method="post">` works without scripts too. With them, the page isn't loaded anew, the button is off while an answer is awaited, and the existing loading bar shows the wait.
- After each step the focus goes to what is new: the list of mistakes, the preview's heading or the new row.
- Answers to a POST have `Cache-Control: no-store`. A request over 64 kB is refused before it is read.
- An empty row counts as no date, so no button for removing is needed.

*Alternative: steps in the browser only.* It wouldn't work without scripts, and the server must check everything anyway.

### 4. Checks are written by hand, in one module
`app/domain/submission.ts` holds the limits, the values of the form as typed, and `parseSubmission(form, now)`. It gives either a complete submission or a mistake for each field, as a code that `app/texts/bg.ts` turns into a sentence. `sofiaMoment(day, time)` in the same folder turns a Sofia date and time into a moment, or null if the clocks skip it.

This settles the open point in `AGENTS.md` about a schema library: none for now. All input is text from one form, most rules compare fields, and the repo already reads addresses and pages this way. A library would add a dependency and still need these rules. `AGENTS.md` will say: check all input on the server with a function in `app/domain/` that accepts only what it knows. We look again when a second large form comes (`manage-own-events`).

### 5. The preview is the event's page
It uses `EventDetailsView` with the submission turned into `EventDetails`. `EventDates` gets no event ID there and then leaves out the calendar links. The share button and the back link belong to the route, so they aren't there either. A box above it says that this is a preview and shows the email as not public.

### 6. Spam: a trap, a limit, and approval
- The trap is a text field moved out of sight, skipped by keyboard and screen readers, with `autocomplete="off"`. If a browser fills it in for a real person, they get the form back with the trap empty and can send again. It doesn't pretend that the event was received.
- Twenty events an hour is far above what we expect, and few enough to look through.

*Alternative: Cloudflare Turnstile.* Stronger, but a new service that needs scripts. The owner chose to wait until `public-launch`.

### 7. Deletion runs inside the database
The migration switches on `pg_cron` and plans `delete_old_submissions()` for every day at 02:30 UTC. Nobody else may call the function.

- "The last date" is the latest end, or start if the end isn't known. Without any performance, the time of sending counts.
- After 30 days it deletes the event if it is unpublished, and otherwise only the row in `event_submissions`.
- It looks only at events that have such a row, so collected events are out of its reach.

*Alternative: a job on GitHub.* It would need another key with rights to delete, and stops when the workflow is switched off.

### 8. The privacy notice is a page of its own
`/privacy` shows text from `app/texts/privacy-bg.ts`. The responsible person's name and address are two values at its top, so they can be changed in one place. The owner provided both (see `proposal.md`). A test fails while either is missing, so the notice can't go online without them.

Draft for the owner's legal check:

> **Лични данни**
> Последна промяна: [дата]
>
> **Кой отговаря за данните ви.** Велизар Стоянов. Пишете ни на velizar.stoyanov@gmail.com.
>
> **Когато изпратите събитие.** Пазим имейла ви, часа на изпращане и код, изчислен от всичко изпратено, включително имейла. Използваме имейла само за да проверим събитието, да се свържем с вас за него и да разпознаем, ако е изпратено два пъти. Часът и кодът ни помагат да спираме спама и повторенията. Не публикуваме нито имейла, нито часа, нито кода. Без имейл не можем да приемем събитието.
>
> **Какво става публично.** Ако одобрим събитието, всички виждат данните за него, включително името на организатора. Не пишете лични данни на деца или на хора, които не са съгласни.
>
> **На какво основание.** Имаме законен интерес да проверяваме събитията, преди да ги публикуваме, и да пазим сайта от спам (чл. 6, пар. 1, буква „е“ от Регламент (ЕС) 2016/679).
>
> **Докога.** Изтриваме имейла ви, часа и кода до 31 дни след последната дата на събитието. Ако събитието не е публикувано дотогава, изтриваме и него. Ако си пишем с вас, писмата са в Gmail на Google. Изтриваме и тях в същия срок.
>
> **Когато разглеждате сайта.** Cloudflare обработва технически данни, като IP адреса ви, за да ви покаже сайта и да го пази. Не използваме бисквитки за проследяване. Не събираме данни за деца. Ако изберете възраст във филтрите, я използваме само за да покажем подходящи събития и не я пазим.
>
> **Кой обработва данните вместо нас.** Supabase пази базата данни във Франкфурт, Германия. Cloudflare доставя сайта. Google пази писмата ни с вас в Gmail. Трите фирми може да обработват данни и извън ЕС.
>
> **Вашите права.** Можете да поискате да видите, поправите или изтриете данните си, да ограничим използването им, или да възразите срещу него. Пишете ни на velizar.stoyanov@gmail.com. Можете и да подадете жалба до Комисията за защита на личните данни: www.cpdp.bg.

### Personal data

| Data | Why | Who sees it | Until |
|---|---|---|---|
| Sender's email | checking the event, questions about it, recognising repeats, later the result | the owner, in Supabase | 30 days after the last date |
| Time of sending | the hourly limit | the owner | the same |
| Fingerprint of everything sent (SHA-256, includes the email) | recognising repeats | the owner | the same |
| Emails between the owner and a sender | questions about the event | the owner, in Gmail | the same, deleted by hand as `docs/deployment.md` says |
| Organiser's public name, and anything personal in the texts | parents need to know who runs the event | the owner; everyone after approval | an approved event stays, others go with the email |

## Risks / Trade-offs

- [Nobody is told about a new event until slice 7] → The confirmation promises nothing about time. `docs/deployment.md` tells the owner where to look. Slice 7 should follow directly.
- [One spammer uses up the 20 events, and real senders have to wait] → The message says when to try again. Nothing becomes public. If it happens, Turnstile comes earlier.
- [The daily deletion fails without anyone noticing] → Supabase lists every run. The owner checks the first one after the merge, and `docs/deployment.md` says where. A warning belongs to `keep-events-current`. While a free project is paused, nothing runs; the next run catches up.
- [`pg_cron` can't be switched on online with the deployment's rights] → The migration fails as a whole before the site changes, and the old version stays online.
- [The hosted database logs more than the local one] → Messages without values, and a test that no refused detail comes back in an error.
- [The notice's text is wrong in law] → The owner has it checked before the merge.
- [An event is deleted by mistake] → The rule has tests for collected, hand-typed and published events and for the days around the limit.

## Migration Plan

1. A normal deployment: two migrations, then the site. The version online doesn't know the new table or functions, so it keeps working. No stored data changes.
2. The owner does the manual checks from `proposal.md`.

**Rollback:** going back to the previous site removes the form. The table, the function and the daily deletion stay, so emails already sent are still deleted on time. To stop sending without going back, a migration takes the right to call `submit_event()` from `anon`; the form then answers 503.

## Decisions made while building

| Decision | Why | What it costs if wrong |
|---|---|---|
| The open page remembers the last form in its memory, and with scripts the preview has its own place in the browser's history. | Back from the preview lost everything, against the scenario "Changing something". Nothing is stored on the device, and leaving the page forgets it. | One short module, `use-submission-steps.ts`. |
| A request without an answer gives the form back with a message (`clientAction`). | A lost connection on a phone would throw away a long form. | A few lines in the route. |
| If the database refuses details that the site accepted, the answer is 503 and a log entry. | It is a fault between the two, or a start that passed in between. | The sender is asked to try again, which may not help. |
| After a 503 the page doesn't say that the event wasn't stored. | Only the answer may be missing. | A sender who changes a detail before sending again can leave two similar events for the owner. |
| Of a database error, the log holds only the code, and the message only for `submit_event()`'s own refusals and for requests without an answer. | Other messages can repeat what was sent. | Rare faults are harder to understand from the log. |
| The hidden field is checked for the preview and for sending, with status 422. | A real person whose browser filled it in learns it at the first step. | None known. |
| A request without a known `intent` is treated as a preview. | It checks and stores nothing. | None. |
| 413 also without a stated size: the request is counted while it is read. | A sender can leave the size out or state a wrong one. | None. |
| Lengths count characters, not UTF-16 units, after trimming and with one line break as one. Prices go up to 999 999,99 € with two decimals. | The site and the database have to agree. | A changed limit has to be changed in both. |
| Of an hour that comes twice in October, the first is meant. An end is at most 24 hours after its start. | The form can't tell the two apart; the table has the second rule already. | An event in that one hour may show the wrong moment. |
| Text of only invisible characters is refused on the form, but a direct call can store some of it. | Approval catches it, and the tables allow it too. | An odd event for the owner to delete. |
| In the preview, links that leave the site open in a new tab, and the organiser's link isn't pinned. | Following it could lose an event that isn't sent yet. The event's real page is unchanged. | A small difference from the real page. |
| A sent event's `created_at` is 1 January 1970, not the time of sending. | Visitors can read that column once the event is published, and it outlives the deletion after 30 days. Nothing reads it. | The time an event was sent is only in `event_submissions`, for as long as that is kept. |
| Reloading the preview gives an empty form, and a preview opened with the browser's Forward button adds one more step to its history. | Keeping the form through a reload would mean storing it on the device. | A sender who reloads the preview has to type the event again. |
| The link to the notice opens in a new tab. | Nothing typed is lost. | None. |
| The hint at the email field says "Няма да го публикуваме. Използваме го само за това събитие." | The old hint promised less use than the notice the owner approved. | One sentence. |
