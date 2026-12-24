# Proposal: keep-events-current

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 3. It changes the database and hides events from the list.
- **Roadmap slice:** 8, `keep-events-current`
- **Agreement:** on 2026-12-24 the owner approved building slices 7 to 13 without being asked, with every design choice and plan approval left to Claude. All choices in this change are therefore **proposed** until the owner has read them.
- **Stacked on:** `approve-event`, which isn't merged yet.

## Why

When collecting stops, the site goes on showing the last known dates as if they were certain. A parent may stand before a closed door with a child. Today GitHub emails the owner only when a collection fails, not when it never starts.

## What Changes

- **Marked after 3 days.** A collected event that wasn't checked at its source for more than 3 days says so on its card and on its page, with the day of the last check and the advice to ask the organiser.
- **Left out after 10 days.** It leaves the list. Its page stays at its address, with the same warning.
- **It corrects itself.** The next successful collection removes the warnings and brings the events back.
- **The owner is told in two independent ways** when a source had no successful collection for more than 36 hours: the site sends one email, and another when the events leave the list; and the daily check on GitHub is red until it is solved.

### Not in this change

- Switching a source off in one place (`add-more-sources`). Until then the guide has a statement that ends the reminders.
- Events that people sent or that were typed in by hand. They have no source to check.
- An email when a source works again.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `event-list`: marks events that weren't checked for too long, and later leaves them out.
- `event-details`: the page warns about them.
- `event-collection`: successful collections are remembered, and the owner hears about a quiet source.

## Impact

- **Code:** the event card and page, the scheduled run of the site, the daily checks, texts, sample events.
- **Database contract:** additive for callers. `upcoming_event_cards()` and `event_details()` return one more column. The first one no longer returns collected events that are out of date, also to the version that is online. New: two private tables and three functions. No event is changed or deleted.
- **Dependencies:** none.
- **Pipeline:** only the comment at the top of `.github/workflows/daily-checks.yml`, which says what the checks look for.
- **Baseline:** not needed; all touched areas have living specs.
- **Existing tests that must change:** those that store collected events with an old `checked_at` and expect them in the list or without a warning, those that list the columns of the two functions, and those of the emails sent in a scheduled run where they count database calls.
- **Documents:** `docs/architecture.md`, `docs/deployment.md`, `AGENTS.md`.
- **Other repos:** none.

## Open questions

None that block building. For the owner: are 3 days, 10 days and 36 hours right? Each is in one place in the database.

## Manual checks before merge

None.

## Manual checks after merge

- The next daily check passes, and names no quiet source.
