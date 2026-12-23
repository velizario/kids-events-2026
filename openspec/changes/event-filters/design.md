# Design

## Context

See `proposal.md` for the reasons. What shapes the approach:

- The database function `upcoming_event_cards(as_of, page_size, page_offset)` chooses, groups and sorts the cards, because only the database can cut the list at 25. `fetchEventPage()` in `app/lib/events.server.ts` calls it for the home page and for `/upcoming-events`.
- The browser keeps a list under its address with the query (`listAddress()` in `app/lib/saved-list.ts`). So filters in the address already get their own saved list, place and refresh.
- `useEventList()` asks for more with only the page and the moment, and the link to the next page in `event-list-end.tsx` is built from the page number alone. Both would lose the filters.
- `events.area` is free text. No real event has an area or a price today.
- `wrangler.jsonc` has `observability` on. Cloudflare then logs the address of each request with its query string, and keeps it for up to 7 days ([Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/), read 2026-12-23).

## Goals / Non-Goals

**Goals:** one place that decides what matches; the same result with and without scripts; no record of a child's age.

**Non-Goals:** counts per choice, choices that change with what is available, a general search language.

## Decisions

### 1. The database function filters, and marks what may not match
A migration replaces `upcoming_event_cards`. Six inputs with the default null are added, and one column at the end:

| Input | Type | Meaning |
|---|---|---|
| `on_weekdays` | `smallint[]` | 1 = Monday to 7 = Sunday, of the start in Sofia |
| `at_times` | `text[]` | `morning`, `afternoon`, `evening` |
| `for_age` | `smallint` | one age |
| `in_categories` | `text[]` | the values of `events.category` |
| `in_area` | `text` | the area as stored |
| `price_limit` | `numeric` | 0 = free |

`is_match boolean` is false when a chosen detail isn't stated. Null or an empty array means no filter.

- Day and time are conditions on performances, before they are grouped into cards. That gives "belong together" and "shows only the times that fit" without more code.
- Age, area and price each give true, false or null, where null means not stated. SQL's own `and` of the three is what the spec asks for: false if any is false, otherwise null if any is null. Rows with false are left out; `is_match` is true only for true.
- An age with one known end counts that end only: the other is replaced by the chosen age.
- Free is `price_min = 0 and price_max = 0`, which gives null by itself for "from 0 €". Other limits are `price_min <= price_limit`.
- Sorting starts with `is_match`, matches first, and goes on as before. So pages of 25 and "load more" need no new idea.

PostgreSQL can't add a column to what a function returns, so it is dropped and made anew in one migration, with the same rights, as was done for `event_details`. A second function beside the old one would leave two answers to "what is upcoming". Overloading isn't possible: a call with the old three inputs would fit both.

*Alternative: filter in the Worker.* It would have to read all events to cut a page, and every rule about days would exist twice.

### 2. One module reads and writes the address
`app/domain/event-filters.ts` holds the type `EventFilters`, the allowed values, `parseFilters(URLSearchParams)`, which gives null for anything invalid, and `filterQuery(filters)`, which writes the choices in one fixed order and leaves out what isn't chosen.

- Example: `/?day=6&day=7&time=morning&age=5&category=workshop&area=lozenets&price=10`.
- `price` is `free`, `10` or `20`. Areas are written in Latin letters, because Bulgarian ones become unreadable when an address is copied. The module maps each to the name that is stored.
- An empty value is no choice, because a form without scripts sends `area=`. A repeated `day`, `time` or `category` counts once. More than one non-empty `age`, `area` or `price` is invalid, as is any unknown value. Other parameters are ignored, as today.
- Written by hand like `parsePageNumber()` and `parseMoment()`; no schema library is needed for this.

These addresses can be bookmarked, so their words stay stable from now on.

### 3. The 24 districts are a list in the code
Банкя, Витоша, Връбница, Възраждане, Изгрев, Илинден, Искър, Красна поляна, Красно село, Кремиковци, Лозенец, Люлин, Младост, Надежда, Нови Искър, Оборище, Овча купел, Панчарево, Подуяне, Сердика, Слатина, Средец, Студентски, Триадица.

*Alternative: offer only areas that upcoming events have.* Today that would be an empty choice, and the choices would change from day to day.

The database doesn't check the list yet: `events.area` stays free text, and existing tests use "Център". An area outside the list would never be found by the filter. No source writes an area today; the first change that stores real ones has to use the list and add a check. A test makes sure that the sample events use it.

### 4. A form in a `<details>` panel
`app/components/event-filters.tsx` is a `<form method="get" action="/">` inside `<details>`, below the page's heading. It works without scripts.

- Day, time and category are groups of checkboxes in a `<fieldset>` with a `<legend>`, drawn as chips with a tick when chosen. Age, area and price are native `<select>` lists, which suit 24 districts on a phone.
- The closed panel says "Филтри". Below it, outside the panel, the chosen filters are written out, with the link "Изчистете филтрите" to `/`.
- With scripts, applying the form goes to the clean address from `filterQuery()` through React Router. The existing loading bar shows the wait.
- The panel's state in the page follows the address: it is made anew, closed, when the filters change. So going back shows the earlier choice.
- `clientLoader` already marks a list from the server with `startAtTop`: the page goes to its top, the focus to the list's heading when what had it is gone, and the live region says "Списъкът е обновен.".

*Alternative: apply at each tap.* Quicker for one choice, but each tap would load a list and move the page under the parent's finger, and it can't work without scripts.

### 5. The second part of the list
A card that may not match has `unsure: true`; others don't have the field, so nothing changes for a list without filters. `UpcomingEvents` in `app/routes/home.tsx` shows sure and unsure cards as two runs of days, the second under the heading "Може би подходящи" with "При тези събития не е посочено всичко, което избрахте.". Headings of the same day in both parts get different IDs.

- When the first page starts with an unsure card, there is no sure one: "Няма събития, които със сигурност отговарят на избора ви."
- When nothing is listed: "Няма събития за избраните филтри."

The version of the saved list stays: the new field is optional, and lists with filters have addresses of their own.

### 6. No record of the age
A child's age without a name isn't stored or tied to a person, but the constitution allows no data about children, so it must not end up in a log by accident.

- `redact_query_string: true` under `observability` in `wrangler.jsonc` removes query strings from the addresses that Cloudflare logs. The installed Wrangler (4.176.2) knows this setting. It affects all pages. We lose the page number and moment in logs, which nobody uses.
- Our own failure log takes only the ID from a request, and a test will hold it to that with filters.
- `Referrer-Policy: same-origin` already keeps the address from other sites.
- What remains: the address is in the visitor's own browser history and tab storage, and in what they choose to share. The database gets the age in the body of a request, not in its address.

**Personal data:** none stored or shown. The chosen age passes through the Worker and the database call, and is seen by no one.

## Risks / Trade-offs

- [Choosing an area or price gives no certain match today] → The page says why, and lists the theatre's events below. The owner chose this knowingly.
- [A source later writes an area in another form, such as "Център"] → Decision 3: the first change that stores areas adds a check.
- [The filters slow the query down] → The index on the start still limits what is read, and there are tens of events, not thousands. The limit of 3 seconds stays.
- [The panel pushes the first event down] → It is closed at first and takes one line, plus one when filters are chosen.
- [Cloudflare changes or misapplies the logging setting] → The owner checks the logs once after the merge.

## Migration Plan

1. A normal deployment: the migration first, then the site. In between, the old site calls the new function with its three inputs and ignores the new column.
2. No stored data changes, so nothing needs migrating.

**Rollback:** going back to the previous site is safe, because the new function serves it too. The database change can stay; if it must go, a new migration makes the old function again. Filtered addresses would then show the whole list, because the old site ignores what it doesn't know.
