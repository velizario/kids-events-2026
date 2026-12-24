# Design

## Context

- `collector/collect.ts` reads the puppet theatre directly: months, then each show. `collector/sources.ts` has a list with one source. `collect.yml` runs daily at 03:17 UTC for one source.
- `collection_sources` (slice 8) has one row for each source that was collected, with the last success. `quiet_sources()` and `take_due_alerts()` read it.
- Who can read events is decided by the access rule "Published events are public" (`is_published`). `upcoming_event_cards()` and `event_details()` run with the caller's rights, so the rule applies to both.
- On 2026-12-24 one or two public pages of each candidate were looked at. None has structured data, so each source needs its own reader (ADR 0002). Both chosen sites allow all paths in robots.txt.

## Goals / Non-Goals

**Goals:** stopping a source takes one tick and works at once; nothing is read without permission; a wrong "same event" never hides a real one.

**Non-Goals:** a general reader for any site, a switch on the site, merging the details of repeated events.

## Decisions

All are proposed: the owner left them to Claude.

### 1. The switch is a column in `collection_sources`
`is_enabled boolean not null default false` and `enabled_at timestamptz not null default now()`, which a trigger sets when the switch goes from off to on. `last_success_at` may be null. The migration sets existing rows and the puppet theatre to on, and adds the two new sources as off. The owner ticks the box in Supabase's Table Editor. No role of the public interface gets rights on the table.

Considered: a setting on GitHub. It can't hide events, and the site couldn't see it.

### 2. Off means unpublished
The access rule for events becomes: published, and not from a source that is off. A function `source_is_shown(source)` with its owner's rights answers for one name; visitors can call it, but get no list of names. A source without a row counts as on here, so events never vanish because of a missing row. List, page and calendar file follow by themselves.

The page answers 404 instead of staying: after a withdrawn permission nothing of the source may be shown. The address isn't lost; it works again when the source is on.

### 3. The job asks first, and storing checks again
Order: settings, record file, switch, permission, pages. `source_is_enabled(name)` is for the job's role only; false for an unknown name. Off ends with exit code 0, because a planned daily run isn't a failure. `store_collection()` refuses a source that isn't on (`KE002`), with the row locked, so switching off during a run also works.

### 4. Permission is a lock in the code
`Source.permittedOn` is the date from the record, or null. With null the job stops. Changing it is a commit that also changes the record, so nobody opens it with a click.

### 5. Quiet means: not collected since the last success or since switched on
`quiet_sources()` and the alerts use the later of `last_success_at` and `enabled_at`, for sources that are on. `hidden` needs a last success more than 10 days ago. For a source that was never collected, the email and the check say so. Switching off drops emails that weren't sent.

### 6. One reader for each source, one form
A `Source` gets `readEvents({ read, months, startedAt, log })`, which returns events as `store_collection()` takes them. The steps of the puppet theatre move from `collect.ts` into its own reader. What readers share, such as dates and text, moves to a common file. The rules stay: an unexpected page is an error, an incomplete entry is skipped and logged.

- **Opera:** `/calendar/YYYY-MM?categories[]=5` for three months, then the page of each performance for the age. The weekday must match. Key: performance and hall. Category `concert`.
- **Theatre "Sofia":** `/repertoires/kids`, then each show's page with its dates. The page gives months without a year: the year is the one in which that month falls within the next 12 months, and the weekday must match. An empty children's repertoire is an error. Key: show and stage. Category `theatre`.
- **Age:** only from a sentence about children, "деца … над N годишна възраст" or "деца (над N години)". Different ages on one page, or none, mean not stated. Above 12, the event is skipped.
- **Titles** stay as the source writes them, also in capitals: changing them would spoil names.

### 7. The same event is recognised while reading
In `upcoming_event_cards()` a performance is left out if another visible, fresh event of another origin has the same start, title and place, and is preferred. Title, venue and address are compared by a small function that keeps only letters and digits, in lower case, and drops words such as "ул.", "бул." and "София" and the postal code. For titles only letters and digits count, without dropping words. The same place means the same address; only if one of them has no address, the same venue. Preferred: collected before sent, then the older record, then the smaller ID. This happens before filters, so a filter can't bring the repeat back.

Considered: deciding while storing. A wrong result would then be stored, and a source that is switched off would leave a gap.

### 8. One run for each source
`collect.yml` starts one job for each source (a matrix, without stopping the others). By hand, the owner chooses one.

## Personal data

None stored. The readers never take the parts of the pages that name people. The draft emails go to general addresses of the theatres.

## Failures and repeats

| What happens | Result |
|---|---|
| The database can't be asked about the switch | The collection fails before any page is requested |
| One source fails | Its own job is red; the others run |
| Switched off during a run | `KE002`, nothing stored |
| The previous version of the job runs on the new database | Works for the puppet theatre, which is on |

## Rollback

Publish the previous version of the site: it works with the changed database. To undo the switch, turn all wanted sources on. No existing data is changed except the new columns.

## Risks / Trade-offs

- The pages of the two new sources can change before permission arrives. Then their readers fail loudly at the first collection and must be adapted.
- Two sources can write the same address so differently that a repeat is shown twice. That is less harmful than hiding a real event.
- Many opera performances are sold out, and we don't say so yet.

## Decisions made while building

- **Permission is checked after the switch.** A source that is off ends green, also without permission, so the daily run isn't red for months. *If wrong:* nobody notices a missing permission until the source is switched on, and then nothing is read.
- **The two theatres' texts aren't taken at all**, only counted out in their records. *If wrong:* their events have no description until the readers are extended.
- **An age is taken only from "за деца" with "над" or "от"**, never from a sentence about prices or performers, and only if the page states one such age. *If wrong:* an age shows as not stated.
- **Theatre Sofia's months have no year.** The reader takes the collected month with that name, and a weekday that doesn't match is an error. *If wrong:* the collection fails loudly.
- **Two spellings of a title count as the same only if letters and digits are the same.** *If wrong:* an event is listed twice.
- **The readers were also run by hand on real pages that were fetched to learn their structure.** Those pages aren't in the repository. This found that Theatre Sofia's page has its main block twice, which the made-up sample now has too.
- **Switching a source off while it is being stored has no test with two connections.** The row lock in `store_collection()` handles it. *If wrong:* one collection is stored for a source that is off, and nobody sees it.
