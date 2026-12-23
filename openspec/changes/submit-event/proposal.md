# Proposal: submit-event

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 3. The first personal data the site stores, a database migration, a new right to write for visitors, and a rule that deletes events.
- **Roadmap slice:** 6, `submit-event`

## Why

One theatre alone won't give parents enough events. This change lets a business, or the owner, send an event through one form without an account. Nothing sent becomes public by itself.

## What Changes

**The form**
- A link on the home page leads to it.
- **Required:** title, category, description, at least one date with its start, place, address, youngest age, organiser's public name, and the sender's email.
- **Optional:** end times, district, oldest age, price and the organiser's link.
- An event can have up to 10 dates.
- Mistakes are explained beside each field, and nothing typed is lost.

**Preview and sending**
- Before sending, the sender sees the event as its page will look, and can go back and change it.
- The event is stored unpublished. The sender sees that it was received and will be public only after approval.
- Sending the same event twice stores it once.

**Against spam**
- A field that people don't see and simple bots fill in.
- At most 20 events an hour are accepted, from all senders together.

**Personal data**
- The sender's email is stored apart from the event. No visitor can read it.
- It is deleted 30 days after the event's last date. An event that isn't published by then is deleted too.
- A short privacy notice in Bulgarian, linked from the form.

### What the owner will notice

**No email arrives yet, for you or for the sender.** That comes with `approve-event`. Until then you look for new events in Supabase, and publish or delete them there. `docs/deployment.md` will show how.

### Not in this change

- Approving by email, and telling the sender the result (slice 7).
- Pictures, accounts, and changing an event after it is sent.
- Cloudflare Turnstile. To look at again before `public-launch`.
- A notice for the whole public site. This one covers the form and the technical data of a visit. Slice 7 adds the email service to it.

## Capabilities

### New Capabilities

- `event-submission`: how someone without an account sends an event, what is checked, and how long their email is kept.
- `privacy-notice`: what the site tells people about their personal data.

### Modified Capabilities

- `event-records`: a visitor can now add an event, but only unpublished and only through the form's own step.

## Impact

- **Code:** two pages and a confirmation page, a link on the home page, checks shared under `app/domain/`, texts, and tests.
- **Addresses:** new are `/submit-event`, `/submit-event/sent` and `/privacy`.
- **Database contract:** additive. A new private table, the function `submit_event()`, and a daily job inside the database (`pg_cron`, an extension that Supabase includes). The version of the site that is online doesn't use them.
- **Dependencies:** none added.
- **Baseline:** not needed. The home page and the event records have living specs.
- **Existing tests that must change.** Approving this proposal approves these edits, and no others:
  - One more press of Tab, because the new link comes before the filters: `tests/browser/event-filters.spec.ts` ("filters can be chosen with a keyboard"), `tests/browser/event-list.spec.ts` ("the keyboard focus is shown around the whole card") and `tests/browser/event-list-return.spec.ts` ("fits, and hides neither the focus nor the loading bar").
  - `tests/routes.test.ts`: the three new addresses in its list.
  - `tests/home.test.ts`: the new link in the five expected lists of all links on the page. Approved by the owner on 2026-12-23, while building.
- **Documents:** `docs/architecture.md`, `docs/deployment.md`, `AGENTS.md` (its open point about a schema library, see `design.md`), and `docs/product/roadmap.md` (the notice comes with this slice).
- **Other repos:** none.

## Open questions

None. The owner answered both on 2026-12-23, for the privacy notice:

1. **Who is responsible for the data?** Велизар Стоянов (Velizar Stoyanov), a person.
2. **Which email address should people write to?** velizar.stoyanov@gmail.com. The owner knows that it will be public.

## Assumptions to confirm in review

- **20 events an hour** for everyone together. A spammer could use them up, and others would then have to wait. We store no IP addresses, so we can't limit each sender.
- **Required details** are stricter than for collected events, because the sender knows them.
- **Price:** one amount means that price for everyone; a second one makes a range; "Безплатно" means free; nothing means "not stated".
- **Dates** lie between now and one year ahead. An end is on the same day as its start.
- **An unpublished event is deleted with the email**, 30 days after its last date. This also covers a sent event that you published and later hid.
- **No schema library.** The checks are written by hand, as for filters, and the database checks again.

## Manual checks before merge

- The owner has the notice's text checked, including the legal basis and data that may leave the EU.
- The owner checks the data processing terms of Supabase and Cloudflare. ([Supabase's terms](https://supabase.com/legal/customer-resources/data-processing-addendum) keep the database in the chosen region, but allow technical data elsewhere.)

## Manual checks after merge

- On a phone, send an event, find it in Supabase, publish it, and see it in the list. Then delete it.
- In Supabase, see that the daily deletion job exists and, a day later, that it ran.
