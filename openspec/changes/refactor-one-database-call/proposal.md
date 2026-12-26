# Proposal

- **Ticket:** none (NOKEY)
- **Type:** refactor
- **Roadmap slice:** none; findings 1, 2 and 7 of the code review of 2026-12-25
- **Risk tier:** 3, because the changed code carries the sign-in token to the database, decides who sees the admin's pages, and logs failures around personal data

## Why

The app calls the database in 13 places, and each repeats the client, the time limit, the catch and the rule for the log. Three of them forgot something, so three failures leave no useful trace. The code that notices a lost connection in the browser is also written eight times.

**Behaviour visible to callers does not change.** Pages, statuses and texts stay the same. Only the log changes, in three places that the owner approved. One answer differs on a wrongly set up site only: see "Risks" in design.md.

## What Changes

- One helper calls the database: with the time limit, an optional access token, the catch, and a code that is safe to log. Nine of the 13 callers use it. The other four log the database's message too, so they stay as they are (see design.md).
- The log changes in three places:
  - a failed file for search engines logs the database's code;
  - a failed question whether an organiser is the admin is logged;
  - a failed count carries the request ID.
- One helper notices that the browser got no answer, for the seven routes and the forms for events.
- Small remains go: IDs that `app/lib/` takes from `app/components/` move to `app/domain/`, an unused text and five needless exports are removed, and the three collectors share the code that groups dates.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None: no requirement changes. The code is covered by `admin-controls`, `event-approval`, `event-collection`, `event-reports`, `event-submission`, `organiser-accounts`, `organiser-events`, `site-publishing` and `visit-counts`.

## Impact

- `app/lib/`, `app/routes/`, `app/components/` (imports), `app/domain/`, `app/texts/admin-bg.ts`, `workers/app.ts`, `collector/`, their tests and `docs/architecture.md`.
- No API, database, setting, dependency or stored data changes.

## Manual checks before merge

None.
