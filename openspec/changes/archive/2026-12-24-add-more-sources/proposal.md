# Proposal: add-more-sources

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 3. It changes the database, access rules, what is public, and the collection job.
- **Roadmap slice:** 9, `add-more-sources`
- **Agreement:** on 2026-12-24 the owner approved building slices 7 to 13 without being asked, with every design choice and plan approval left to Claude. Switching on a source is **not** part of that. All choices here are **proposed** until the owner has read them.
- **Stacked on:** `keep-events-current`, which isn't merged yet.

## Why

One theatre has about a dozen shows a month. The site needs at least 40 upcoming events, so it has to read more official sources. With several sources, the owner must be able to stop one at once, for example when a theatre withdraws its permission, and an event that comes in twice must not be listed twice.

## What Changes

- **Two more sources can be collected:** the Sofia Opera and Ballet (its children's performances) and Theatre "Sofia" (its children's shows). Together with the puppet theatre that makes three.
- **Both are off** and stay off: neither has given permission yet. Permission is recorded in the code, and without it a source can't be collected even if someone switches it on.
- **The owner switches a source on or off** with a tick in Supabase. Off means: it isn't read any more, its events disappear from the list and their pages at once, and there are no reminders about it. On again brings everything back.
- **The same event is listed once** when two sources, or a source and a sender, have it at the same time and place.
- **Each source is collected on its own:** a failure of one doesn't stop the others.
- **Drafts of the emails** that ask the two theatres for permission, for the owner to send.

### Not in this change

- Switching on a source, or asking a theatre: the owner does both.
- The Sofia Philharmonic: without scripts, its page has only the current month. Atelie 313 has no dates on its own pages, the city library writes free text (ADR 0002), and Muzeiko's terms say non-commercial use.
- Texts, photos and prices of the two new sources: they need permission first.
- Marking sold-out performances. The opera's page says so; the brief leaves the question open.
- A switch on the site itself (`admin-controls`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `event-collection`: several sources, permission as a lock, the switch, and what is taken from each source.
- `event-list`: the same event once.
- `event-details`: no page for events of a source that is off.

## Impact

- **Code:** the collection job (one reader for each source behind a common form), the names of sources in emails, sample events.
- **Database contract:** `collection_sources` gets a switch and the time it was last switched on; `last_success_at` may be empty. `store_collection()` refuses a source that is off or unknown. The rule for who can read events also asks whether the source is on. `upcoming_event_cards()` leaves out repeats. New function for the job: `source_is_enabled()`. The version that is online keeps working. No event is changed or deleted.
- **Dependencies:** none.
- **Pipeline:** `collect.yml` runs once for each source and offers all of them by hand.
- **Baseline:** not needed; all touched areas have living specs.
- **Existing tests that must change:** those that store collections have to switch their made-up source on first; those of the job's order of steps and of its settings.
- **Documents:** `docs/sources/`, `docs/deployment.md`, `docs/architecture.md`, `AGENTS.md`.
- **Other repos:** none.

## Open questions

None that block building. Before Theatre "Sofia" is switched on, it has to say where its children's shows are played: its contact page says at another theatre, its show pages name its own stage.

## Manual checks before merge

None.

## Manual checks after merge

- The next daily collection is green for all three sources, and the two new ones say that they are switched off.
- When a theatre agrees: record it, switch the source on, collect by hand, and compare with the theatre's site.
