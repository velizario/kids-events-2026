# Proposal

- **Ticket:** none (NOKEY)
- **Type:** refactor
- **Roadmap slice:** none; findings 3, 4 and 5 of the code review of 2026-12-25
- **Risk tier:** 3, because it has a database migration and changes a function that shows organisers their own events

## Why

Three copies of the database are kept in step by hand. The current version of an SQL function has to be searched for among up to six migrations. The app reads JSON answers with types written by hand, which no test compares with the real answers. And the rule for an event's state is written in two functions. If one copy changes and another doesn't, nothing fails until a visitor sees it.

**Behaviour visible to callers does not change.**

## What Changes

- `supabase/schema.sql`, a generated file with the current schema, written by `npm run db:schema` from the local database. The migrations stay the source. Its difference shows what a migration really changes.
- The database tests, which run in the pipeline's database job, generate the types and the schema again and fail if they differ from the committed files.
- For each JSON answer that the app casts to a type written by hand, a database test reads the real answer through the app's own code.
- A new migration lets `my_events()` ask `event_state()` instead of repeating its rule. Before it, a database test pins every state.
- `AGENTS.md` names the command, and says that a function is copied from the schema file and not from an old migration.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None: no requirement changes. The code is covered by `organiser-events`, `organiser-accounts`, `admin-controls`, `event-approval`, `event-collection`, `event-details` and `event-reports`.

## Impact

- One migration, `supabase/schema.sql`, `scripts/`, `package.json` (commands only), `tests/db/`, the settings of the database tests, `AGENTS.md` and `docs/architecture.md`.
- **Database contract:** `my_events()` keeps its name, columns, results and rights. Its only caller is the site, whose previous version keeps working.
- No dependency, setting or stored data changes.

## Manual checks before merge

None.
