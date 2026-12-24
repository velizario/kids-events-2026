# Design

## Context

- `events.checked_at` is set by each successful collection for every event it finds. Coming performances of events it doesn't find are removed. So an event that still has a coming date was found by the last successful collection, and its `checked_at` tells how fresh it is.
- `upcoming_event_cards()` decides what is on a list page; `event_details()` reads one event and already returns `checked_at`. The site passes the moment (`as_of`) to both.
- The site runs `sendDueEmails()` every 10 minutes (`scheduled` in `workers/app.ts`), with emails in `event_emails`. `write()` in `send-emails.server.ts` takes any kind of email that it doesn't know for a refusal.
- `scripts/daily-checks.ts` has a list of checks. Collecting runs daily at 03:17 UTC, the daily checks at 07:43 UTC.
- GitHub emails the owner about a failed scheduled run, but not about one that never started.

## Goals / Non-Goals

**Goals:** correct also when every job is dead; one place for each number; an email a day is never sent for the same problem.

**Non-Goals:** switching sources off (slice 9), a general store for notices, checking events without a source.

## Decisions

All are proposed: the owner left them to Claude.

### 1. Freshness is decided while reading
An SQL function `unchecked_since(checked_at, as_of)` returns `checked_at` if it is more than 3 days before `as_of`, else null. Both reading functions return it as the new column `unchecked_since`. `upcoming_event_cards()` leaves out events whose `checked_at` is more than 10 days before `as_of`, before filters and paging, so pages stay full. A null `checked_at` means no source, which a table rule already guarantees.

PostgreSQL can't add a column to a function's result, so both are dropped and made anew in one migration, with the same rights. They run with the caller's rights, so visitors can call the small function too; it only compares two moments. The site that is online reads columns by name and goes on working.

*Alternatives:* a job that unpublishes old events: it can die like the collection, and it would mix with the admin's own hiding. Hiding at once: one failed night would empty the site.

### 2. Why 3 days, 10 days and 36 hours
The puppet theatre publishes its programme for a month and rarely changes it. One or two failed nights are normal and not worth worrying parents. After 10 days a new month's programme may be missing altogether. 36 hours is one missed daily collection and half a day of delay.

### 3. One warning on the page for both levels
The parent needs the same advice in both cases. The warning stands above the dates in `EventDetailsView`, and only if a date remains. The card gets one more line of text. Neither relies on colour.

### 4. Sources get a table
`collection_sources`: `name` (primary key), `last_success_at`. `store_collection()` writes it at its end, in the same step, so a failure writes nothing. The migration fills it from the newest `checked_at` of each source. The latest `checked_at` alone isn't enough: it doesn't move when the programme is empty.

### 5. The site's emails about sources
`source_alerts`: `id`, `source` (cascade), `quiet_since` (the `last_success_at` it is about), `kind` (`quiet` or `hidden`), and the same fields for tries as `event_emails`; unique by source, `quiet_since` and kind. `take_due_alerts(site_key)`:

1. deletes unsent alerts that no longer apply: the source was collected since, or `quiet` was overtaken by `hidden`;
2. adds the ones that are missing;
3. claims those that are due with `for update skip locked`, with the pauses of `take_due_emails()`.

`record_alert_result(site_key, alert_id, was_sent, problem)` works like `record_email_result()`. Delivery is at least once with the alert's ID as `Idempotency-Key`. The text depends only on stored values, so a repeat is identical.

They are functions of their own because the site that is online would send an unknown kind from `take_due_emails()` as a refusal. The scheduled run asks for them; the runs after a visitor's request don't. Sending itself is shared code.

### 6. The daily check
`quiet_sources()` returns name and last success of the sources that are quiet, for the role of the secret keys only. A second entry in `CHECKS` calls it. It works without email settings and when the site is down; the email works when GitHub's schedule doesn't start.

### 7. A source stopped on purpose
Its events are marked and leave the list by themselves. To end the reminders, the guide has `delete from collection_sources where name = …`. The next collection adds the source again. Slice 9 replaces this by a switch.

## Personal data

None. The email goes to the admin and names a theatre.

## Failures and repeats

| What happens | Result |
|---|---|
| Two runs at once | Unique rows and `skip locked`: one email |
| The run dies after sending | A repeat with the same key, which Resend drops within 24 hours |
| Database can't be reached | Logged; next run in 10 minutes |
| Both watchers are dead | Parents still see the warnings, because decision 1 needs no job |

## Rollback

Publish the previous version of the site: it works with the changed database. The list then still leaves out old events; a new migration can restore the former functions. No existing data is changed.

## Risks / Trade-offs

- If the only source is quiet for 10 days, the list says that there are no upcoming events. The owner has been told daily for more than a week by then.
- The daily check is red every day while a source is quiet. That is intended.
- A successful collection of wrong data counts as a check. The rules against suspicious collections cover that.

## Decisions made while building

- **Order in the scheduled run:** emails about sent events go first, and at the limit of the service (`status_429`) those about sources aren't taken. Why: people wait for the first ones. If wrong: the owner hears of a quiet source later, but still from the daily check.
- **`alerts_not_taken` is a log event of its own,** while failed tries keep `email_failed` with the kind. Why: the log tells which of the two questions failed. If wrong: a name to change.
- **The readable name of a source is in the email texts,** with its name in the database as the fallback. Why: only the admin reads it. If wrong: a new source has a technical name in one email.
- **The samples have three made-up sources,** so the local site shows the mark, the warning and both emails. Why: nothing else shows them without waiting for days. If wrong: only local data.
- **Existing tests changed:** exact column lists got `unchecked_since`; tests that look far into the future set the last check to that moment, because old checks now hide events; tests of the daily checks expect two checks. No rule was dropped.
