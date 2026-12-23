# ADR 0003: Emails, and the site's own key

- **Status:** accepted 2026-12-24 under the owner's general approval for slices 7 to 13; to be confirmed by the owner
- **Date:** 2026-12-24
- **Deciders:** Claude, with the plan of `approve-event`

Limits were checked on 2026-12-24. This replaces the "Email" row of ADR 0001.

## Context

The owner decides by email which sent events become public, and the sender hears the result. For that the site has to read who sent an event, publish it, and send emails that aren't lost when something fails. Until now it could only do what any visitor can.

## Decision

1. **The site proves itself with a key of its own**, `SITE_KEY`, a random secret of at least 32 characters. The database keeps only its SHA-256. A few database functions take the key and do one thing each: show a sent event, decide on it, hand out due emails and store what became of them. The code in the link for the admin is made from the same key and the event's ID, so no links are stored.
2. **Resend is called with `fetch`**, not with the `resend` package that ADR 0001 named. The site needs one request with JSON. The package would bring more code into the Worker for that, and its address couldn't be replaced by a stand-in as simply.
3. **Emails wait in the database, and the Worker sends them**: right after an event or a decision, and every 10 minutes in a scheduled run of the same Worker (`triggers` in `wrangler.jsonc`). A failed email is tried again after growing pauses.

Considered:

- Supabase's secret key in the Worker: it also reaches login accounts and collected events.
- Emails from inside the database (`pg_net`): Resend's key and the texts would have to be there.
- Cloudflare Queues: one more service, for a few emails a day.
- A scheduled run on GitHub, as for collecting: it can come late or not at all, and it would need the key as well.

## Consequences

- Whoever gets `SITE_KEY` can read who sent the events that are stored, and decide on those that wait. They reach nothing else. Replacing the key ends all links that were sent before.
- New database functions for the site ask for the key first. Never give the Worker one of Supabase's secret keys instead.
- An email is sent at least once. Resend drops a repeat with the same `Idempotency-Key` for 24 hours, and refuses it if the content differs. So the text of an email must not depend on the current time.
- A scheduled run may use 10 ms of computing on Cloudflare's free plan, so it sends at most 10 emails and uses no template library. It takes one of the account's five free triggers.
- Without its settings the site sends nothing and works as before.
- Resend keeps emails for 30 days in the United States. The privacy notice must name it before the first email to a real sender.
