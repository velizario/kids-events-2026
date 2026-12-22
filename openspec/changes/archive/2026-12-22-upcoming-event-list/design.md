# Design

## Context

See `proposal.md` for why, and `specs/` for the behaviour.

- The home page (`app/routes/home.tsx`) is static. The only database call is in `app/routes/health.ts`, through `createSupabaseClient()` in `app/lib/supabase.server.ts`, with a 3-second timeout and a structured failure log. This change follows that pattern.
- The database has one function and no tables. `supabase/config.jsonc` sets `auto_expose_new_tables` to false, so a new table is unreachable until rights are granted.
- `npm run verify` must work without Docker. ADR 0001 chooses Vitest and Playwright; only Vitest is installed.
- `AGENTS.md` leaves open where business rules live. This change decides it.

## Goals / Non-Goals

**Goals:**
- A list that behaves the same for 10 events and for 1,000.
- Access rules tested through the same interface an outsider would use.
- A data model that slices 2, 4 and 5 extend by adding, not by rebuilding.

**Non-Goals:**
- Caching and speed tuning.
- Columns for later slices: address, description, organiser, source, last checked, photo.
- Approval statuses. Slices 6 and 7 define them.

## Decisions

### 1. Two tables: `events` and `event_performances`

| `events` | Type | Rule |
|---|---|---|
| `id` | uuid | primary key, generated |
| `title` | text | required, not blank |
| `category` | text | `theatre`, `workshop`, `concert`, `museum`, `festival`, `sport`, `other` |
| `area` | text | optional, not blank |
| `age_min`, `age_max` | smallint | optional, 0 or more, min ≤ max |
| `price_min`, `price_max` | numeric(8,2) | optional, 0 or more, min ≤ max, max only with min |
| `is_published` | boolean | required, default false |
| `created_at` | timestamptz | required, default now |

| `event_performances` | Type | Rule |
|---|---|---|
| `id` | uuid | primary key, generated |
| `event_id` | uuid | required, references `events`, deleted with it |
| `starts_at` | timestamptz | required, not infinite, unique per event |
| `ends_at` | timestamptz | optional, after the start, at most 24 hours later |

An index on `starts_at` serves the list. `price_min` = `price_max` is a single price, and only `price_min` means "from".

- *One row per performance with the title repeated:* simpler to read, but the same show would have several addresses in slice 2, and every correction would have to be repeated.
- *A Postgres enum for the category:* harder to change later than a check constraint.
- The 24-hour limit makes a multi-day festival one performance per day. That keeps "which day does this belong to" a matter of the start date only.

### 2. Access: rights and row rules, both needed

Row-level security is on for both tables. `anon` and `authenticated` get `select` only. The policies show an event when `is_published` is true, and a performance when its event is visible. No write rights and no write policies exist, so writes fail twice over. `service_role` gets nothing until the collector needs it in slice 4.

`authenticated` is included because an organiser who is logged in (slice 10) must still see the public list.

### 3. The database builds the cards

A read function, `upcoming_event_cards(as_of, page_size, page_offset)`, returns one row per card: the event's details, its Sofia day, and the performances that remain at `as_of`. It does the grouping, "stays until it ends" and the sorting, with the `bg-x-icu` collation for titles and the ID as a last tie-break. It runs with the caller's rights (`security invoker`), so the row rules still apply, and returns at most 100 rows a call. Besides "not ended", it asks for a start less than 24 hours before `as_of`. The 24-hour limit of decision 1 makes this change no result, and it lets the index on `starts_at` be used.

A page is counted in cards, and a card is several performances. Only the database can cut the list at exactly 25 cards without reading more than it needs.

- *Fetching performances and grouping in the app:* the rules could be tested without Docker, but a page of performances can end in the middle of a card. Getting that right needs extra queries and more code.

Rules that decide what is on a page therefore live in database functions. Rules that need no stored data are plain functions in a new folder, `app/domain/`. `AGENTS.md` and `docs/architecture.md` record this.

### 4. Pages by number, at a fixed moment

The app asks for 26 cards from position (page − 1) × 25. The 26th only tells whether there are more.

The first page also gives the browser the moment it was made for. Later loads send that moment back, so an event that ends in the meantime can't shift the list. A newly published event can still push a card down into the next page; the browser drops cards it already has, by event and day.

- *Continuing after the last card instead of by page number:* also covers an event removed while someone scrolls, which can make this design miss one card until the next visit. But it needs a longer, more fragile address and gives search engines no simple page links. Not worth it for this traffic.

### 5. Two ways to the same cards

| Address | For | Answers |
|---|---|---|
| `/` and `/?page=2` | first visit, search engines, no scripts | a complete page, with a link to the next one |
| `/upcoming-events?page=2&from=<moment>` | loading while scrolling | the cards as JSON |

Both use one function in `app/lib/events.server.ts`, which takes the Supabase client as an argument so that database tests can call it. The page links leave out the moment, so search engines don't meet a new address on every visit.

The browser part is a small hook. An `IntersectionObserver` watches a marker one screen above the end of the list and calls `fetch`. What to show next (adding cards, one heading per day, dropping repeats, loading, failed, finished) is decided by plain functions in `app/domain/event-list.ts`. With scripts on, the next-page link is replaced by the loading message.

- *React Router's fetcher on `/`:* less code, but a failed load goes to the page-wide error screen and the parent loses the list.
- *A scrolling library:* not needed for one marker.

Both addresses check their input before any database call, with a hand-written parser: pages 1 to 400, and a valid moment that isn't in the future. Anything else is a 404.

### 6. Display and errors

Components in `app/components/` only display; texts and formats come from `app/texts/bg.ts`. The page keeps its main heading, the site name. Weekend day headings get their own style. Cards are not links until slice 2 gives them a target.

On failure the app logs `event_list_failed`. The home page throws a 503 response, which the existing error page in `app/root.tsx` displays; `/upcoming-events` answers 503 as JSON. The log code in `health.ts` moves to `app/lib/log.server.ts` and is shared; the health log entry stays the same, and `tests/health.test.ts` checks that.

Pictures are an emoji on a coloured block per category, as in the approved mockup. Emoji look a little different per phone, and real illustrations can replace them later without a data change.

Types come from the database: `npm run db:types` writes `app/lib/database.types.ts`, which is committed. `verify` then needs no database.

### 7. Tests

| What | How | Runs in |
|---|---|---|
| Joining pages, input checks | unit tests | `verify` |
| Cards and texts | rendered to HTML with `react-dom/server`, already installed | `verify` |
| Pages, JSON, 404, 503, timeout, log | real app with a local stand-in database, as in `tests/health.test.ts` | `verify` |
| Tables, access rules, card function | real local Supabase | `verify:db` |
| Scrolling, failed load, trying again | Playwright with Chromium at phone size, real app with the stand-in database | `verify:browser` |

`verify:db` uses its own `vitest.db.config.ts` and files in `tests/db/`, which `vitest.config.ts` excludes. Tests act as a visitor or a signed-in user through `supabase-js`. They add and remove their own records with `supabase db query`, which targets the local database unless told otherwise. No administrator key is needed. The tests never reset the database, so local data survives. The function takes the moment as an argument, so its tests use fixed dates in a far-off year where sample events can't interfere. If the database isn't running, the command fails with a message that says so; it never skips.

Browser tests live in `tests/browser/` as `*.spec.ts`, so Vitest doesn't pick them up. They need no Docker.

*pgTAP through `supabase test db`* was the alternative for the database. It would add another test tool and skip the public interface that an outsider uses.

### 8. Pipeline

A new `.github/workflows/project-checks.yml` runs two parallel jobs on pull requests: `database` (`db:start`, `verify:db`) and `browser` (install Chromium, `verify:browser`). It is a separate file because `aidd-checks.yml` comes from the AIDD preset. It has read-only repository rights and needs no secrets.

### 9. Sample events

`supabase/seed.sql`, already named in `supabase/config.jsonc`, runs on `npm run db:reset` and on the first `db:start`. It adds enough made-up events for at least 60 cards over the following weeks, on every day of the week, plus an unpublished one. Dates are calculated from the day it runs. When they have passed, `npm run db:reset` renews them.

## Personal data

None. The tables have no fields about organisers or children, and the log holds only an event name, cause and request ID. The database tests create a temporary user with an `@example.test` address in the local database and delete it afterwards.

## Risks / Trade-offs

- [An access rule mistake exposes unpublished events] → Separate rights and row rules, and tests for both roles through the public interface on every pull request.
- [Sample events reach a public site] → `supabase db push` leaves seed data out unless asked. Slice 3 decides what the private preview shows.
- [A play stays listed after it starts, when parents may not be let in] → Chosen by the owner. The card shows start and end.
- [An event removed while someone scrolls can hide one card until the next visit] → Accepted, see decision 4.
- [Slice 2: returning from an event page would lose the loaded cards and the place in the list] → Doesn't happen yet, because cards aren't links. Slice 2 must handle it.
- [Endless scrolling makes a page footer unreachable] → There is no footer. When slice 12 adds the privacy notice, its link must go elsewhere, such as the top of the page.
- [Two more pipeline jobs of a few minutes each] → They run in parallel with the other checks.

## Migration Plan

1. The migrations only add things. No existing data needs migrating: there are no tables, and nothing is deployed yet.
2. Locally: `npx supabase migration up` keeps local data; `npm run db:reset` rebuilds and loads the samples.
3. **Roll back:** revert the pull request, then run `npm run db:reset` locally. Once the migrations are deployed, the revert must keep the files in `supabase/migrations/`, because `supabase db push` refuses when the database has versions that are missing locally. Add after them a new migration that drops the function, `event_performances` and then `events`. This deletes stored events, so export them first. The old code works with the tables in place, so the code can be rolled back alone.
