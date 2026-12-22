# Design

## Context

See `proposal.md` for why, and `specs/` for the behaviour.

- `loadEventPage()` in `app/lib/event-page.server.ts` reads cards with a 3-second limit and logs a failure through `logFailure()`. Routes turn `null` into a 503. The event page follows this pattern.
- `upcoming_event_cards` decides which performances remain. `AGENTS.md` keeps such rules in database functions.
- `useEventList()` holds the loaded cards in the page's memory. React Router throws that away when another route opens.
- The root route already has `<ScrollRestoration />`. It restores the position as soon as the page has rendered, so it works only if the list has its full height by then.
- The home page hands `asOf`, the moment it was made for, to the browser. Later loads reuse it.

## Goals / Non-Goals

**Goals:**
- One rule for "still to come", shared by the list and the event page.
- One way of keeping the list that covers going back, returning after a while, and losing the connection.
- No new dependency.

**Non-Goals:**
- Caching on the server.
- A readable address with the title in it. It can be added later as a redirect without breaking the ID address.

## Decisions

### 1. Five optional columns on `events`

| Column | Type | Rule |
|---|---|---|
| `description` | text | not blank |
| `venue` | text | not blank |
| `address` | text | not blank |
| `organiser` | text | not blank |
| `organiser_url` | text | matches `^https?://\S+$` |

All may be null. The existing rights and row rules cover them, because the `select` right is on the whole table. **This also means any later column on `events` is public at once**, so a submitter's contact details (slice 6) need their own table. The migration says so in a comment.

- *Tables for venues and organisers:* avoids repeating names, but nothing uses them yet. Slice 10 can add organisers when they have accounts.
- *Checking the link only when it is shown:* React 19 already blocks `javascript:` links, but a broken link would still be shown. The database check covers both, and every way an event can get in.

### 2. A read function `event_details(wanted_id, as_of)`

It returns no row or one: the event's details, `performances` (those that remain at `as_of`, earliest first) and `last_performance` (the latest start, or null). It is `stable`, `security invoker`, has an empty `search_path` and the same rights as `upcoming_event_cards`. Unpublished and unknown events both give no row, so the site can't tell them apart either.

The rule for "remains" is the same expression as in `upcoming_event_cards`. A database test runs both functions on the same performances at the same moments and compares them, so they can't drift apart.

- *Reading the tables directly and filtering in the app:* no migration for the function, but the rule would then exist in SQL and in TypeScript.

### 3. Routes

| Address | File | Answers |
|---|---|---|
| `/events/:eventId` | `app/routes/event.tsx` | the page |
| `/events/:eventId/calendar.ics?start=<moment>` | `app/routes/event-calendar.ts` | one calendar entry |

Both use `loadEventDetails()` in `app/lib/event-details.server.ts`, which tells "not found" (404) from "failed" (503, logged as `event_details_failed`). `app/domain/event-id.ts` accepts only a lowercase UUID, so a wrong address never reaches the database.

`start` needs no parser: it is compared as text with the starts of the remaining performances, and anything else is a 404. It is the natural key, since an event can't have two performances with the same start.

Components in `app/components/` only display. The picture and the times move out of `event-card.tsx` into their own files, because the page uses them too. Dates on the page use `formatDay()`, with the loader's moment.

### 4. Calendar file, written by hand

`app/domain/calendar.ts` builds the text: one `VEVENT` with `UID`, `DTSTAMP`, `DTSTART`, `DTEND` if known, `SUMMARY`, `LOCATION` and `URL`. Times are in UTC, so no time zone definition is needed. Text is escaped, and lines are folded at 75 bytes without splitting a Cyrillic letter. `UID` is the event ID plus the start.

The answer is `text/calendar` without `Content-Disposition`, because an iPhone offers to add the event only when the file isn't marked as a download. The link is a normal one, not a client-side navigation.

- *A Google Calendar link:* smoother for some Android users, but needs a Google account and an end time, which we would have to guess.
- *A library:* about 40 lines don't justify one.

### 5. Sharing and directions

`navigator.share()` where it exists, otherwise `navigator.clipboard`. An `AbortError` means that the parent changed their mind: it is not reported, and it clears an earlier message. The button appears only when scripts run, through `useScriptsRun()`, which moves from `event-list-end.tsx` to `app/lib/`.

Directions use Google Maps' documented address, `https://www.google.com/maps/dir/?api=1&destination=<address>, София`, which opens the app on both kinds of phone if it is installed.

The page's title and description also go into `og:title` and `og:description`, so a shared link shows a readable preview. `og:url` and a picture need the final domain and wait for slice 12.

### 6. Keeping the list while an event is open

Cards become React Router `<Link>`s, with the clickable area stretched over the card. After each change the list is saved in `sessionStorage`, under the list's address: `{ cards, hasMore, page, firstPage, asOf }`, where `page` is the last one loaded. That is the same shape the server gives, so `startEventList()` can continue from it.

The home route gets a `clientLoader`, which React Router runs for navigations inside the site but not for the first load of a page:

1. A saved list that is at most an hour old is returned at once, unless it is on the screen: then this is a refresh (decision 7). Nothing is asked from the server, so going back is instant and works without a connection.
2. Otherwise it asks the server, for at most 10 seconds.
3. If that fails and there is a saved list, it returns the saved one with `refreshFailedAt`, the time of the failure. The page shows its notice by it, and a repeated failure is announced again because the time differs. With no saved list, the failure goes to the error page as today.

Because the cards are there at the first render, `<ScrollRestoration />` finds the full height and restores the place. The opened card is saved too and gets the focus on return.

The event page's link to the list goes back in the history when the parent came from the list (`<Link state>` says so). Otherwise it is a normal link to `/`. On opening an event from the list, the focus moves to its title, since the browser announces nothing on a client-side navigation. An error page reached that way does the same. A small "Зарежда се…" bar in `app/root.tsx` shows a pending navigation.

A blocked or full `sessionStorage` is ignored: the list then starts from the top, as today. The list on the screen is also remembered in memory (`rememberShownList()`), so a failed refresh can't lose it even then.

`routeDiscovery: { mode: "initial" }` in `react-router.config.ts` tells the browser about all routes with the first page. By default React Router asks the server about every link that appears, so again for each 25 cards, and there are few routes.

- *Normal links and the browser's own page cache:* no code at all, but browsers built into other apps often lack that cache, and it is off in our test browser, so it couldn't be tested.
- *Memory only:* lost when the event page is reloaded, for example after a visit to the organiser's site.

### 7. Refreshing an old list

`isOutdated(asOf, now)` in `app/domain/event-list.ts` is the only place with the one-hour rule. The home page checks it when it opens and on `visibilitychange` (to visible), `pageshow` (from the browser's page cache) and `focus`. If it is true, it calls React Router's `revalidate()`, which runs the `clientLoader` above. So returning after a night and going back from an event share the same path and the same failure handling. A check during a refresh does nothing.

The part of the page that holds the list is keyed by `asOf`. A new list therefore starts from a clean state, and a load that was still running for the old one is cancelled. The page then scrolls to the top. The live region and the notice sit outside that part, so they survive. The notice is `position: sticky`, because the parent may be far down the list.

`asOf` is the server's clock and `now` the phone's. A phone that is over an hour ahead refreshes on every return. That costs one request each time and can't loop, since only a return triggers it.

- *Reloading the whole page:* one line of code, but without a connection the parent would get the browser's error page instead of the list.
- *Removing ended events in the browser:* needs no request, but shows no new or changed events, and would repeat the "remains" rule in TypeScript.
- *A new way to call `/upcoming-events`:* changes an address that today requires a moment, for something the home page's own loader already gives.

### 8. Tests

| What | How | Runs in |
|---|---|---|
| Columns, rules, access, `event_details` | real local Supabase | `verify:db` |
| Calendar text, event IDs, the one-hour rule | unit tests | `verify` |
| Page, calendar file, 404, 503, timeout, log | real app with the stand-in database | `verify` |
| Card link, back, focus, refresh, sharing | Playwright, with its clock for "an hour later" | `verify:browser` |

The stand-in database today answers every call as if it were `upcoming_event_cards`. It learns to answer by function name, and existing tests keep working unchanged.

## Personal data

- **Organiser's name:** shown to everyone, so that parents know who runs the event. It is meant to be a public or business name, but a person running workshops may use their own. No contact details are stored. This change stores made-up names only; the privacy points in the brief must be settled before real ones arrive in slices 4 and 6.
- **`sessionStorage`** holds public event cards only, in the parent's own browser, until the tab closes.
- **Google Maps** learns about a visitor only when they tap the directions link.
- **Logs** hold the event name, cause and request ID, as today.

## Risks / Trade-offs

- [Some Android phones may only download the calendar file, needing one more tap] → Manual check before merge. A Google Calendar link can be added next to it if it bothers people.
- [Browsers built into other apps, such as Facebook's, may not open calendar files] → Accepted. The date is on the page.
- [An event withdrawn within the last hour stays in a kept list] → Its page gives a 404. The same is true today of a list that is left open.
- [An event with daily performances for months makes a long page] → None today. Add a "more dates" part when a real source has one.
- [After a release that changes the shape of a card, a tab may hold a saved list in the old shape] → The storage key has a version number, to be raised with the shape.
- [Three existing test files change] → Named in the proposal, and limited to what the new behaviour contradicts.

## Migration Plan

1. One migration adds the columns and their rules, and one adds the function. Existing events need no migrating: the new details stay empty and are shown as not stated.
2. Locally: `npx supabase migration up` keeps local data. Loading `supabase/seed.sql` again gives the samples their new details.
3. **Roll back:** revert the code first; it works with the extra columns in place. Nothing is deployed yet, so locally `npm run db:reset` finishes it. Once deployed, keep the migration files and add a new one that drops the function and then the columns. That deletes the stored details, so export them first.
