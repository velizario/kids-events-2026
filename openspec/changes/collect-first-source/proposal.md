# Proposal

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Roadmap slice:** 4, `collect-first-source`
- **Risk tier:** 3: a database migration, a new secret, a pipeline job, rules that publish and remove events, and a source that is switched on

## Why

The site shows only made-up events. This change brings in the first real ones, from the Sofia Puppet Theatre (sofiapuppet.com), without anyone typing them. Afterwards the owner can judge whether collected events look good enough to add more sources.

## What Changes

- **Daily collection:** a job reads the theatre's programme for this month and the next two, and the page of each show in it. Events for children and families are published at once. Shows for adults, and entries without a known place, are skipped and named in the job's log.
- **No AI:** fixed rules read the pages. If a page doesn't look as expected, the job fails, changes nothing, and GitHub emails the owner.
- **Changes at the theatre are followed:** a performance that the theatre moved or removed doesn't stay on the site. If more than half would disappear at once, nothing changes until the owner confirms it.
- **Event page:** shows when a collected event was last checked.
- **Made-up events go:** they are deleted online, deployments no longer load them, and the notice about them disappears. They stay for local development.
- **Deployment check:** accepts a site without upcoming events, as long as the list says so.

### Beyond the roadmap's wording

- The roadmap puts "last checked" and vanished events in slice 8. The constitution requires the first for every collected event, and without the second a moved show would appear at both times. Slice 8 keeps hiding, marking and watching over several sources.
- ADR 0001 planned a Cloudflare Worker for collection. This change uses a scheduled GitHub job instead; `design.md`, decision 1, says why. A new ADR records it, and that no AI is used.

## Capabilities

### New Capabilities
- `event-collection`: which events are taken from official sources, how they are kept in step with the source, and what happens when that fails

### Modified Capabilities
- `event-records`: an event can hold its source and when it was last checked; a collection job can write, but only collected events
- `event-details`: the page of a collected event shows when it was last checked
- `site-publishing`: no made-up events, no notice about them, and a deployment check that accepts an empty list

## Impact

- **New:** `collector/`, `.github/workflows/collect.yml`, four migrations, `docs/sources/`, `docs/adr/0002-event-collection.md`
- **Changed:** `scripts/deploy.ts`, `scripts/check-site.ts`, `app/root.tsx`, the event page and its texts, tests, `docs/`, `README.md`, `AGENTS.md`
- **Database:** additive for the site, its only consumer. `event_details()` returns one more column, which the previous version ignores. The migration deletes the made-up events, also locally; `npm run db:reset` brings them back there.
- **New development dependency:** `node-html-parser` 9.0.22 (MIT), used only by the job
- **New GitHub secret:** `SUPABASE_COLLECTOR_KEY`
- **Theatre's site:** about 20 to 30 requests a day, five seconds apart
- **Living specs:** all behaviour that changes has one. No other repository is affected.

## What parents will notice

- **Prices are "not stated":** the theatre's pages have none. They are on theatre.art.bg, which we don't have permission for.
- **Areas are "not stated"** until the owner confirms them for the two halls.
- **A show that plays in both halls appears as two events,** one for each address.
- **The list can be short or empty,** for example around 1 to 8 January.
- **Pictures stay our own illustrations.** The theatre allows its photos, but showing them needs storage and resizing: a change of its own.

## Not in this change

Other theatres, ticket sites, sold-out marks (this source has none), photos, filters, a switch for each source, and end times. The theatre states only a duration.

## Manual checks before merge

- [x] The owner gave the date of the theatre's written permission: 2026-12-23. It goes into `docs/sources/sofia-puppet-theatre.md`, without names or addresses of people.
- [ ] The owner creates the Supabase secret key for the job and saves it in GitHub as `SUPABASE_COLLECTOR_KEY`.

## Manual checks after merge

- [ ] The deployment is green, and the made-up events are gone
- [ ] The owner starts the first collection by hand, and compares five events with the theatre's site
- [ ] The owner receives GitHub's email about a failed run, tested as `docs/deployment.md` describes, by starting the job once without its key

## Open questions for the owner

1. **Which city areas are the two halls in,** ул. "Ген. Гурко" 14 and бул. "Янко Сакъзов" 19? The area filter in slice 5 needs them. Until then they stay "not stated".
2. **What contact may the job name in its requests to the theatre?** Proposed: only the name `KidsEventsSofia`, because the theatre already knows the owner.
