# Design

## Context

See `proposal.md` for the reasons. What shapes the approach:

- Events are one row with one place, and performances are rows below it (`supabase/migrations/`). Only the database administrator can write; `service_role` has no rights to either table.
- The theatre's pages were read on 2026-12-23. They are `windows-1251`, declared in the header and in the page. `programa.php?year=2027&month=01` has the heading "Програма Януари 2027" and always three blocks: "Салон “Ген. Гурко 14”", "Салон “Я. Сакъзов 19”" and "Представления на други сцени". An entry reads "10 Януари, неделя, от 11:00 часа" (the hour can have one digit), then a link ending in `___<number>` with the title and a mark: "детска", "семейна" or "за възрастни". February was empty, with all headings.
- A show's page has an optional age badge ("0", "4", "4+"), a duration, the credits, and the text about the show in a block of its own. For at least one show that text is itself a list of credits.
- Its robots.txt allows `*` and reserves rights for AI training.
- The repository is private. Cloudflare and Supabase are on their free plans.

## Goals / Non-Goals

**Goals:** nothing wrong reaches parents without someone noticing; a second source later needs only its own page reader and record.

**Non-Goals:** a general framework for sources, a table of runs, parallel collection, photos.

## Decisions

### 1. A scheduled GitHub job, not a Cloudflare Worker
`.github/workflows/collect.yml` runs `node collector/collect.ts` daily at 03:17 UTC, and by hand.

- Cloudflare's free plan allows 10 ms of computing and 50 requests per run, which is too tight for about 30 pages. The Worker would also need its own deployment, and email of its own for failures.
- GitHub has none of these limits, and emails about failed scheduled runs. That meets the constitution's rule about alerts before our own email exists (slice 7). Four minutes a day is about 120 of the 2,000 free minutes a month.
- The owner's first idea was also a separate script on a schedule.
- **Against it:** GitHub can delay or drop a scheduled run, and a dropped one sends no email. The event page then shows an older check date. Slice 8 has to watch for this.

ADR 0002 records this and replaces the "Event collection" row of ADR 0001. It also records that no AI is used: the pages are regular, the result can be tested, and nothing is sent to an AI service. To be reconsidered for a source in free text.

### 2. Reading and storing are separate
| File | Task |
|---|---|
| `collector/puppet-theatre.ts` | Pure functions: a programme page and a show page in, plain records or an error out |
| `collector/fetch-page.ts` | One page at a time, five seconds apart, 30-second limit, no redirects to another host, decoding by the declared encoding, the name `KidsEventsSofia` |
| `collector/collect.ts` | The run: which months, which shows, skipping, storing, log, exit code |
| `collector/sources.ts` | The known sources and the path of each one's record in `docs/sources/` |

`collect.ts` gets its page fetcher, store, clock and log as arguments, like `deploy()` in `scripts/deploy.ts`, so tests need no network. A run fails before the first request when the record file is missing.

**HTML:** `node-html-parser`, as a development dependency. Patterns over raw HTML would break on harmless changes and mishandle characters such as `&ldquo;`. `parse5` has one dependency fewer but no search by class; `cheerio` brings ten.

**Checking input:** the readers accept only what they know, and the database checks again. No schema library yet: the first form (slice 6) is the better moment to choose one.

### 3. Strict about the page, lenient about an entry
- **The run fails** when the page's shape is wrong: missing heading or hall, unknown date text, a weekday that doesn't match, a link without a number, a show page without its title, or an answer other than 200.
- **The entry is skipped and logged** when the page is fine but the entry isn't for us: adults, unknown mark, other stage, youngest age above 12.
- Place names and addresses come from a fixed table for the two halls: "Салон „Ген. Гурко“", ул. „Ген. Гурко“ 14, and "Салон „Янко Сакъзов“", бул. „Янко Сакъзов“ 19. Their area is empty until the owner confirms it.
- The duration isn't turned into an end time: we don't know about a break or a late start.
- The category is `theatre`, or `workshop` when the title contains "работилница".

### 4. One event per show and hall
An event has one place, but shows play in both halls, sometimes on the same day. The identity at the source is `<show number>/<hall>`, for example `8103/gurko`.

Moving the place to the performance would be cleaner, but changes the list, the event page and the calendar file. If parents find two entries confusing, that is a change of its own.

### 5. The database stores a collection in one step
A migration adds:

- `events.source`, `events.source_key` and `events.checked_at`: all or none, and `(source, source_key)` unique. They are public like the whole table, and hold nothing private.
- `store_collection(source, months_from, months_until, events, accept_fewer)`, `security definer` with an empty `search_path`, executable only by `service_role`. In one transaction it:
  1. locks by source, so that two runs can't mix;
  2. counts the stored upcoming performances in the period and those that would disappear, and raises an error if that is more than half, unless `accept_fewer`;
  3. adds or updates events by source and key. A new one is published; for an existing one `is_published` isn't touched;
  4. adds performances and removes the upcoming ones that are missing from the input;
  5. returns the numbers added, changed, removed and kept.
- `event_details()` with `checked_at`. Its result changes, so it is dropped and created again in the same transaction, with the same rights.
- The deletion of the made-up events (IDs starting with `5eed0000-`).

Dates go in as Sofia date and time. The database converts them, so summer time is handled in one place.

**The key:** `store_collection` is called with a Supabase secret key made for this job. That role has no rights to the tables, so the key can only call the function. It could still manage login accounts, of which there are none yet; to be reviewed before slice 10. The alternative, the deployment's token, could change the whole database.

### 6. The pipeline
- `collect.yml` starts on a schedule or by hand, with two inputs: the source, and "accept fewer performances". It runs only for `main`, has read-only rights, its own group without cancelling, and a limit of 15 minutes. Only the last step gets `SUPABASE_PROJECT_REF` and `SUPABASE_COLLECTOR_KEY`.
- The owner stops collection by disabling the workflow on GitHub.
- `tests/deploy.test.ts` says today that no other workflow uses a deployment secret. That test is narrowed on purpose: `collect.yml` may use these two and nothing else.
- Log lines are JSON with the run's ID, numbers, and titles of skipped shows. Never the key or the project's ID.

### 7. The site without made-up events
- `deploy.ts` loses the step that loads samples. `supabase/seed.sql` stays for local use.
- `checkSite()` accepts a home page without event links only if it shows the text for an empty list.
- `root.tsx` loses the notice, and the loading bar stays as it is.
- The event page shows "Последна проверка: 23 декември" when `checked_at` is known.

### 8. Tests
Existing tools only. The saved pages in `tests/sources/` keep the theatre's structure and encoding, but their titles, texts and people are made up: real names don't belong in tests, and the theatre's texts don't need to be copied. Readers and runs: `npm test`. The function and its rights: `npm run verify:db`.

## Personal data

None is stored. The theatre's pages name authors and performers; the credits block is never read, and a text that contains credits is dropped. A description can still name the author of the story. Logs hold titles only.

## Risks / Trade-offs

- [The theatre or its Cloudflare protection refuses GitHub's servers] → The run fails and reports it. We don't work around it; the owner asks the theatre to allow the name, or we choose another place to run. Known only after the first run.
- [The page changes in a way that still looks right] → Weekday check, unknown marks skipped, the rule of half, and the owner's comparison after the first run.
- [A real, large cancellation is refused] → The owner starts a run that accepts it.
- [Only the current month is left and few dates remain, so one removal is more than half] → A false alarm at worst, solved the same way.
- [A sold-out show looks available] → The theatre's programme doesn't say so. The link leads to its page.
- [Parents see an empty list on holidays] → Accepted while the site is private.

## Migration Plan

1. The owner creates the key and the secret, and gives the date of the permission.
2. Merge. The deployment applies the migration and publishes the site; the list is empty.
3. The owner starts the first collection by hand and compares it with the theatre's site.

**Existing data:** made-up events are deleted; nothing else needs migrating.

**Previous version:** works on the new database, with an empty list, until the new one is published.

**Rollback:** disable the workflow. If needed, a new migration unpublishes events with this source. The added columns and function can stay. Going back to the previous site would bring back the notice that events are made up, so correct forwards instead.
