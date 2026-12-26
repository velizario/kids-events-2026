# Architecture: kids-events

Describes what exists today. Planned parts are marked as planned; the choices behind them are in `docs/adr/`. Keep this file current: outdated architecture docs are worse than none.

## Context

```
                    Resend (email)
                          ▲
browser ──► kids-events (Cloudflare Worker) ──► Supabase (Postgres)
                                                    ▲
official sources ──► collection job (GitHub, daily) ┤
                     daily checks (GitHub) ─────────┘
```

## Main flows

### Flow 1: show a page
1. `workers/app.ts` receives the request and passes it to React Router.
2. The matching route in `app/routes/` renders on the server, with texts from `app/texts/`.
3. `workers/app.ts` adds headers to every answer it gives. `X-Robots-Tag: noindex, nofollow` tells search engines not to list it, and `Referrer-Policy: same-origin` tells the browser not to pass the site's address on to other sites. The page for deciding on an event (flow 12) has `strict-origin` instead. `Content-Security-Policy: frame-ancestors 'none'` forbids every site to show ours in a frame, and `X-Content-Type-Options: nosniff` forbids browsers to guess a file's type.
4. Cloudflare serves the built files, such as scripts, styles and the icon, without running the Worker. `public/_headers` gives them the same headers, and lets browsers keep the files under `/assets/`, whose names change with their content, for a year. The development server ignores this file.
5. The page tells the browser about all routes at once (`routeDiscovery` in `react-router.config.ts`), so it doesn't ask the server about each link that appears.
6. Every page has a header with the site's name. `App` in `app/root.tsx` adds it to every page but the home page, which has a larger opening of its own. Only the error pages of the home page and of the root bring their own header. On a wide screen it lines up with an event's page and the form for an event, which are wider than the others. The name leads home, in a new tab on the two pages with the form for an event, so that nothing typed is lost.
7. Fonts and drawings are files of the site under `/assets/`, so showing a page asks no other company for them. The page asks early (`preload`) for the Cyrillic heading font.

### Flow 2: list upcoming events
1. `GET /` and `GET /?page=2` are complete pages of 25 cards, each with a link to the next. The filters are in the address too, for example `/?day=6&day=7&age=5&page=2`. `app/domain/event-filters.ts` reads and writes them. A page number that isn't 1 to 400, or a filter with an unknown value, is a 404, before any database call.
2. The loader in `app/routes/home.tsx` takes the current moment once and calls `loadEventPage()` in `app/lib/event-page.server.ts`, which reads the cards within 3 seconds.
3. The page groups the cards by day. Events that may not match the filters, because they don't state a detail, are marked `unsure` and form a second part below. It uses the loader's moment, not the browser's clock, so the server and the browser render the same text. Each day starts with a calendar page. The colours of days and cards go by their place in the list (`app/domain/list-colours.ts`), and an event's drawing follows from its ID (`app/domain/event-drawing.ts`), as on its own page.
4. If the cards can't be loaded, `event_list_failed` is logged with its cause and a request ID, and the answer is the error page with status 503.
5. `GET /upcoming-events?page=2&from=<moment>` (`app/routes/upcoming-events.ts`) gives the same cards as JSON, `{ cards, hasMore }`, for loading more while a parent scrolls (flow 3). It takes the same filters. `from` is the moment the home page was made for, which the home page hands to the browser, so that events ending in the meantime don't shift the pages.
6. The page and the moment are required. The moment must be written as `toISOString()` writes it and must not be in the future. A wrong or missing value is a 404, before any database call; a failed load is a 503, logged like the home page's. All answers are JSON and are never cached.

### Flow 3: load more while scrolling
1. In the browser, `useEventList()` in `app/lib/use-event-list.ts` watches the end of the list. When it is less than one screen below the visible part, the hook asks `/upcoming-events` for the next page, with the moment of the first page. There is never more than one load at a time.
2. `eventListReducer()` in `app/domain/event-list.ts` decides what the list becomes: it joins days, drops cards that are already shown, and knows when the list is finished.
3. The filters are sent with each load, so only events that they allow are added.
4. A network error, a status other than 200 or no answer within 10 seconds is a failed load. The cards stay, and the page offers a button to try again; it never tries again by itself.
5. Screen readers hear about loading, the number of added events, failure and the end from one live region in `app/components/event-list-end.tsx`.
6. Without scripts, the link to the next page stays in place of the loading message.

### Flow 4: show one event
1. `GET /events/<id>` is an event's permanent address. The loader in `app/routes/event.tsx` takes the current moment once and calls `loadEventDetails()` in `app/lib/event-details.server.ts`, which reads the event within 3 seconds.
2. An ID that isn't a lowercase UUID is a 404, before any database call. An unknown and an unpublished event give the same 404: the database returns no row for either.
3. If the event can't be loaded, `event_details_failed` is logged with its cause and a request ID, and the answer is the error page with status 503.
4. The page groups the remaining dates by Sofia day, or says that there are none and shows the last one. It shows three days and folds the rest in a `details`, which needs no scripts; where somebody checks an event (flows 7, 12, 15 and 19), all days are open. The card's colour and drawing follow from the event's ID (`app/domain/list-colours.ts`, `app/domain/event-drawing.ts`). On a wide screen the dates stand beside the card. A detail that isn't known is named as not stated. The page's title and description are also its preview when the link is shared.
5. Links lead to the organiser's site (the page holds two, of which the width of the screen decides the one displayed) and, if the address is known, to directions in Google Maps. Google learns about a visitor only when they follow that link, and neither site is told where the visitor came from.
6. For a collected event, the page shows the Sofia day on which it was last checked.
7. Each remaining date has a plain link to `GET /events/<id>/calendar.ics?start=<moment>` (`app/routes/event-calendar.ts`). It reads the event the same way, and finds the performance whose start is written exactly like that; anything else is a 404, and a failed load a 503. `app/domain/calendar.ts` writes the file: one entry with times in UTC, no end unless it is known, and the same identity each time. No answer of this address is cached.
8. With scripts, a button shares the event's title and address. `useShare()` in `app/lib/use-share.ts` uses the device's own sharing and, where there is none or it fails, copies the address and says whether that worked. The address is the page's own, without query or hash.

### Flow 5: return to the list
1. Filters are part of the list's address, so each choice has a list of its own. Going back shows the earlier choice with its list. Applying or clearing filters first forgets the list kept for the new address, in `app/lib/use-filter-changes.ts`, so that the result starts from its top. The shortcuts, links to common filters, do the same when they open in the same tab.
2. After each change the home page saves its list in the browser's `sessionStorage`, under the list's address: the cards, the page that was opened and the last one loaded, the moment the list was made for, and the card that was opened. `app/lib/saved-list.ts` reads and writes it. The key has a version number, to be raised when the shape of the list or of a card changes.
3. Going back from an event runs the `clientLoader` of `app/routes/home.tsx`; the first load of a page doesn't. A saved list that is at most one hour old (`isOutdated()` in `app/domain/event-list.ts`) is shown at once, without asking the server, so this also works without a connection. Online it works even after the event page was reloaded, because browsers keep the list's code (flow 1); with the development server it doesn't. Otherwise the server gives a new list, shown from its top (flow 6).
4. The saved cards are there at the first render, so React Router finds the full height and restores the place. The opened card gets the focus. A load that was running or had failed starts again when the end of the list is near.
5. The event page's link to the list goes back in the history when the event was opened from the list. Otherwise, and without scripts, it is a normal link to `/`.
6. If the browser blocks its storage, or what it holds can't be read, the list comes from the server and starts from the top of its first page.

### Flow 6: refresh an old list
1. Applying filters gives a new list in the same way as a refresh: the page goes to its top and screen readers hear about it.
2. A list more than one hour old is loaded again when a parent returns to it. `useListRefresh()` in `app/lib/use-list-refresh.ts` checks its age when the page opens, becomes visible, comes out of the browser's page cache or gets the focus. There is one refresh at a time, and no timer starts one.
3. A refresh runs the same `clientLoader` as going back from an event. For a list on the screen it always asks the server, for at most 10 seconds. The old cards stay and can be used meanwhile.
4. A new list replaces the part of the page that is keyed by the list's moment, so a running load of the old one is cancelled. The page goes to its top, and the focus to the list's heading if it was on something that is gone.
5. If the refresh fails, the loader gives the old list back, marked with the time of the failure. The list on the screen is remembered in memory for this, so it also works when the browser keeps nothing. Cards, place and loading more stay as they were, and a notice at the bottom of the screen offers to try again.
6. Screen readers hear about the result from a live region in `app/components/list-refresh.tsx`, outside the part that is replaced.
7. The list's moment is the server's, and "now" is the phone's. A phone more than one hour ahead refreshes each time the page is opened or returned to, but only once.

### Flow 7: send an event for approval
1. `GET /submit-event` is an empty form in five numbered parts, open to anyone. A star marks what is required. The home page links to it in its opening, also when the list is empty. Beside the field for the email, the form links to the privacy notice (flow 8), which opens in a new tab so that nothing typed is lost.
2. Each step is a POST to the same address, with the whole form in it. The pressed button's `intent` says what to do in `app/routes/submit-event.tsx`: `add-date` gives the form with one more row, up to ten, and checks nothing. `edit` gives the form back from the preview. `send` sends the event. Anything else is checked like `preview`.
3. `readSubmissionRequest()` in `app/lib/submission-request.server.ts` turns the request into the form as typed. `readFormFields()` counts while reading and stops above 64 kB, which is a 413 with a page of its own. Missing, repeated or unknown fields never cause an error.
4. `parseSubmission()` in `app/domain/submission.ts` checks it. With mistakes the answer is a 422: the form with everything typed, each mistake at its field, and a list of links to the fields above it.
5. The preview is the event's page (flow 4) without calendar links and sharing, below a box with the sender's email. Its links open in a new tab, and the one to the organiser isn't pinned to the screen. It has the whole form in hidden fields. The database isn't asked.
6. `send` checks the form again. `sendSubmission()` in `app/lib/send-submission.server.ts` then calls the database function `submit_event()` and waits at most 3 seconds for its whole answer. `stored` and `repeated` both lead to `/submit-event/sent` with a 303. That page knows nothing about the event, so anyone can open or reload it. It promises the result by email only when the site has its email settings (flow 11), and leads to another empty form, to the list and, where accounts exist, to `/my-events`.
7. If the event can't be sent, the form comes back filled in, with a notice: 429 for too many events within an hour, and 503 for any failure. After a 503 the event may be stored all the same, which the notice doesn't hide; sending it again stores nothing new. The failure is logged as `submission_failed` with a request ID and its cause. Of a database error that is only the code, and the message only when `submit_event()` itself refused the details, because other messages can repeat what was typed.
8. The form has a trap: a field that people don't see (`app/components/trap-field.tsx`). If it is filled in, `preview` and `send` give the form back with a notice and an empty trap (422), and nothing is stored.
9. Nothing typed is stored between steps, on the server or in the browser, and no answer to a POST is cached. React Router refuses a POST that comes from another site.
10. All steps work without scripts, as complete pages. With them the page stays, the buttons are off while an answer is awaited, and what is typed stays in its fields. Either way the focus goes to what is new: `autofocus` moves it on a page from the server, and `app/lib/use-submission-steps.ts` in the browser.
11. With scripts the preview has a place of its own in the browser's history. The open page remembers the last form in memory, so Back, like the preview's button, shows it filled in without asking the server. Forward then shows the form too, never an old preview. Leaving the page forgets it. The confirmation takes the preview's place, so Back from it shows an empty form.
12. With scripts, a request that gets no answer or a 413 gives the form back with everything typed and a notice above it (`clientAction` in the route, with `sendOrKeep()`). Any other failure is the error page. If the connection is lost after the event was received, the confirmation still appears, without the promise of an email.
13. The kind of event is chosen with radio buttons. With scripts there is also a field to write or pick it in, kept at the same choice by `app/lib/use-written-kind.ts`. It has no name, so only the buttons are sent.
14. „Безплатно“ isn't ticked at first. With scripts, ticking it switches both price fields off (`app/lib/use-free-tick.ts`), so a price typed before isn't sent, and a link to a mistake in them leads to the tick. Without scripts they stay on, and the server refuses a price together with „Безплатно“.

### Flow 8: read the privacy notice
1. `GET /privacy` (`app/routes/privacy.tsx`) is a page of text only, open to anyone. It asks the database nothing and needs no scripts.
2. The text is in `app/texts/privacy-bg.ts`. The responsible person's name and email address are two values at its top, and a test fails while either is missing. The date of the last change is there too, and is changed by hand with the text.
3. The notice has to stay true: a change to what is stored, for how long, or who processes it changes the notice too.

### Flow 9: health check
1. `GET /health` calls the database function `health_check()` through `app/lib/supabase.server.ts`.
2. It answers 200 if the database replied within 3 seconds, otherwise 503. A failure is logged with its cause and a request ID.

### Flow 10: collect events
1. `.github/workflows/collect.yml` runs `collector/collect.ts` every day for each source in a job of its own, or by hand for one. Reading comes first and storing last, so a failure while reading changes nothing.
2. The job stops before any request if a setting is wrong or the source has no record in `docs/sources/`. It asks the database whether the source is on: if not, it ends without reading anything. If it is on but has no permission in the code (`permittedOn`), it fails.
3. `collector/fetch-page.ts` gets one page at a time, five seconds apart, under the name `KidsEventsSofia`. Anything but a proper page from the source's own site ends the run; nothing is tried twice.
4. The source's own reader (`puppet-theatre.ts`, `opera.ts` or `theatre-sofia.ts` in `collector/`) chooses the pages and turns them into records with fixed rules, without AI. A page that doesn't look as expected ends the run. An entry that isn't for us is skipped and logged.
5. The database function `store_collection()` stores everything in one step or nothing. It refuses to remove more than half of the coming performances, unless the owner allows it for that run.
6. Each line of the log is JSON with the run's ID. A failed run is red on GitHub, which emails the owner.

### Flow 11: send emails about sent events
1. The database keeps the emails that are due (`event_emails`, see "Data"). `app/lib/send-emails.server.ts` sends them: right after an event was received or decided on, in `waitUntil()`, so nobody waits for it, and every 10 minutes from `scheduled` in `workers/app.ts` (`triggers` in `wrangler.jsonc`). Only the scheduled run also sends the admin the emails about quiet sources (`source_alerts`).
2. `emailSettings()` in `app/lib/email-settings.server.ts` gives all settings or none: `SITE_KEY`, `SITE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_EMAIL`, and `EMAIL_API_URL`, which is Resend's address unless set. Without them nothing is sent and the emails stay in the database. If only some are set, or one is wrong, each run names them in the log (`email_settings_wrong`); pages don't, because anyone could fill the log.
3. A run takes at most 10 emails and sends one after another with `fetch`, for at most 10 seconds each. `app/texts/emails-bg.ts` writes them as text and as HTML, in which everything people typed stays text. The email to the admin has a link made by `app/lib/review-link.server.ts`, which opens the page of flow 12. The emails to a sender name the contact address of the privacy notice for replies, never the admin's.
4. The email's ID is its `Idempotency-Key`, so Resend drops a repeat within 24 hours. It refuses one whose content changed, so the texts don't depend on the current time.
5. Each result is stored. A problem is a short code: `status_<number>`, `no_answer`, `broken_answer`, or `not_written` for an email that the site couldn't make. After a 429 the run stops; the emails it had already taken keep their planned next try.
6. The log has `email_failed` with the run's ID, the kind of email, the try and the code. `emails_not_taken` and `email_result_not_stored` are about the database. No entry says whom an email is for.

### Flow 12: decide on a sent event
1. `/review-event/<id>?code=<code>` is the link in the email to the admin. The route `app/routes/review-event.tsx` first checks the form of the ID, that the site has its email settings, and the code. If any is wrong, the answer is the 404 of an unknown event, before any database call. No answer of this address is cached.
2. `GET` reads the event with `submission_for_review()` within 3 seconds and changes nothing, because mail programs open links too. The page has a box with the sender's email, the event as its page will look (flow 4) but with all its dates, and two forms: one publishes, the other refuses with an optional reason.
3. `POST` decides with `decide_submission()`. `parseReason()` in `app/domain/review.ts` checks the reason first: more than 500 characters, or one that the database can't store, is a 422. An unknown button is a 400.
4. After a decision, also an earlier one, a 303 leads back to the link. The page then says what was decided and offers no choice. It links to the event's page only while the event is public. The first decision stands. A new one starts sending the email to the sender (flow 11).
5. An event without a date left can only be refused; a request to publish it is a 409. If the decision can't be confirmed within 3 seconds, the answer is a 503 with the reason still in its field. Trying again is safe. Without scripts the same 3 seconds also cover reading the event again, and the page can come without it.
6. A change of a public event (flow 19) comes here too. The page says so, lists what differs (`eventChanges()` in `app/texts/event-changes-bg.ts`) and links to the public version. Approving puts the change into the event that it changes, whose address stays. What the organiser took back can't be decided.
7. The log has `decision_failed` and `review_not_loaded` with a request ID and a code of the database, never its message. The site never logs the code of the link, and Cloudflare's logs leave out what comes after `?` in the address. They can hold request headers, so every answer of this address, also for scripts, has `Referrer-Policy: strict-origin`: the page's requests name only the site's origin as `Referer`. Not `no-referrer`, because the forms would then send `Origin: null` and be refused. `strict-origin` would name the origin to other sites too, so the page's links to them have `noreferrer`.
8. All of it works without scripts. With them, a request that gets no answer keeps the page and the reason, with a notice.

### Flow 13: tell the owner what the site can't
1. `.github/workflows/daily-checks.yml` runs `scripts/daily-checks.ts` every day, or by hand. It is apart from the collection, so stopping that doesn't stop it, and apart from the site, whose own emails may be what fails.
2. The script runs every check in its list, also after one that fails. It asks the database with the collection job's key.
3. The check of the emails calls `waiting_too_long()`. It fails if an email about a sent event or a report has waited for more than 6 hours. If the database has no key of the site, it looks only at events that have waited that long for a decision: this is the owner's reminder on a site without email settings, and nobody expects its emails. A deployment stores or deletes the key together with the settings.
4. The check of the sources calls `quiet_sources()` and fails if there is any. The site's own emails say the same, but only with email settings, and once.
5. A database that can't be asked is a failure too. The log is like that of flow 10. It has numbers, sources and what to do, and never whom an email is for. A failed run is red on GitHub, which emails the owner.

### Flow 14: an organiser signs in and sees their events
1. All of it exists only with the setting `ORGANISER_ACCOUNTS=on`. Otherwise these addresses are a 404 and nothing links to them. `app/root.tsx` tells the pages which it is.
2. `/sign-in` asks for the address and then for the code. `app/lib/sign-in-service.server.ts` has Supabase Auth send the code (10 seconds at most) and check it (3 seconds). The answer is the same whether there is an account or not. The log has a status and a code of the service, never the address, the code or the service's message.
3. The two tokens go into the cookie `__Host-organiser`: `HttpOnly`, `Secure`, `SameSite=Lax`, 30 days. The middleware `withOrganiser` in `app/lib/organiser-session.server.ts` reads it for the pages that need it, renews tokens that run out within 30 seconds, sets or removes the cookie, and forbids storing the answer. If the service can't be reached, the cookie stays.
4. The site reads the address from the token without checking its signature, only to show it and to fill it in. The database checks the token.
5. `/my-events` shows what `my_events()` gives, and the way to `/admin` if `is_admin()` says so. If that question fails, the page comes without it and the failure is logged. A session that has ended leads to `/sign-in`. `/sign-out` ends the session at Supabase and removes the cookie, also when Supabase can't be reached. `/delete-account` asks once more and calls `delete_my_account()`.
6. While signed in, the form for sending an event (flow 7) uses the account's address whatever the request says. The event is still sent as a visitor. The address is also in a hidden field, so nothing is lost if the session ends meanwhile.
7. Supabase counts tries by IP address, and all of them come from the Worker: ADR 0004.

### Flow 15: the admin hides an event, blocks a sender or switches a source
1. The admin signs in as in flow 14. The database compares the SHA-256 of the proven address with the one that the deployment stored from `ADMIN_EMAIL`, for each question again.
2. `/admin` shows what `admin_overview()` gives, and with `?q=` what `admin_find_events()` finds. A waiting event leads to its decision page (flow 12). `/admin/events/<id>` shows any event and offers what fits its state.
3. Each step is a form that calls one database function. The page then says what became of it. A step that the database didn't confirm says so, and can be repeated without harm.
4. An organiser who isn't the admin gets a 404 (`KE003`). Whoever isn't signed in goes to `/sign-in?next=…` and comes back; `next` can only be one of these two pages.

### Flow 16: a visitor reports a mistake
1. Without email settings, `/events/<id>/report` is a 404 and nothing links to it. Otherwise it is a form with radio buttons for the five reasons, of which one is required, and an optional text of at most 500 characters. `parseReport()` in `app/domain/report.ts` checks it. With mistakes the answer is a 422: the form with everything typed, and the focus on the first mistake.
2. `report_event()` stores it in `event_reports` if the event is public. It needs the site's key, so nobody can go around the Worker. More than 20 in an hour are refused; from the fourth open report about one event on, the visitor is thanked and nothing is stored. The confirmation, `/events/<id>/report/sent`, leads back to the event and to the list. It knows nothing about the report.
3. The email to the admin goes out as in flow 11, with `take_due_reports()` and `record_report_result()`, after the answer and in the scheduled run.
4. The admin closes a report on `/admin` with `admin_close_report()`, which deletes it. The job `delete-old-reports` deletes the others after 90 days.

### Flow 17: count visits
1. After each answer, `workers/app.ts` asks `countedKinds()` in `app/domain/visit.ts` what it adds: a view for the list or an event, a visit if the request came from outside the site. Robots that say so, pages loaded in advance and errors add nothing.
2. A click on the link to an organiser sends `POST /count-click` with `navigator.sendBeacon()`, which doesn't delay the link.
3. `count_visits()` raises one number for each day and kind in `daily_counts`. Nothing about the visitor or the event is sent or stored. It runs in `waitUntil()`, and a failure is only logged, with the ID of the request. Without email settings there is no key, and nothing is counted.
4. `/admin` shows the totals from `admin_site_use()`.

### Flow 18: search engines
1. Only with `SITE_LISTED=on` may anything be listed. `mayBeListed()` in `app/domain/listing.ts` names the few pages; `workers/app.ts` tells search engines not to list any other answer. A new page isn't listed until it is added there.
2. `/robots.txt` forbids nothing and names `/sitemap.xml`, which holds the public pages and the events of `upcoming_event_ids()`. While listing is off, both are a 404.
3. Public pages name their one address (`app/lib/page-address.tsx`). An event's page also has its dates as schema.org `Event` data (`app/domain/event-markup.ts`), without anything that isn't stated.

### Flow 19: an organiser cancels or changes their event
1. `/my-events/<id>` shows one event from `my_event()` and only the steps that its state allows. Somebody else's event is a 404. Each step is a form that calls `manage_my_event()`, and the page then says what became of it. Repeating it is safe.
2. A cancelled event leaves the list at once. Its page stays, says so above everything else, and has no calendar files. Bringing it back needs no approval, because nothing about it has changed.
3. `/my-events/<id>/change` is the form of flow 7, filled in by `formOfEvent()` in `app/domain/change-form.ts`. Both forms share their steps: `answerSubmission()` in `app/lib/answer-submission.server.ts`. The dates in the form replace all earlier ones. If the session has ended (401), or the event can't be changed now or another change waits (409), what was typed stays.
4. The admin decides as in flow 12, and the organiser gets the result by email. Until then the public version stays. Cancelling the event also withdraws its change.

## Components

| Path | Responsibility |
|---|---|
| `workers/app.ts` | Entry point on Cloudflare Workers; adds the headers that all its answers have, and starts the scheduled run |
| `public/_headers` | The headers of the built files, which Cloudflare serves without the Worker |
| `app/root.tsx` | Page shell, with the header and the bar that says the next page is loading |
| `app/routes/error-page.tsx` | Error page, for the shell and for each page |
| `app/routes.ts`, `app/routes/` | Addresses, pages and endpoints |
| `app/components/` | Parts of a page that only display what they are given |
| `app/lib/supabase.server.ts` | Database client with an anonymous visitor's rights, and `callDatabase()`, the one way to call a function of the database: with a time limit, for who is signed in if there is a token, and with only a safe code after a failure. Four callers use the client themselves, because they log the database's message too: the list, an event's page, the health check and sending an event; server only |
| `app/lib/events.server.ts` | Reads one page of event cards from the database; server only |
| `app/lib/event-page.server.ts` | The same for a visitor's request: adds the time limit and logs a failure; server only |
| `app/lib/event-details.server.ts` | Reads one event for a visitor's request, and tells "not found" from "failed"; server only |
| `app/lib/form-fields.server.ts` | Reads the fields of a form from a request, up to a size; server only |
| `app/lib/submission-request.server.ts` | Reads the form for sending an event from a request; server only |
| `app/lib/answer-submission.server.ts`, `app/lib/submission-steps.ts` | The steps that the forms for sending and for changing an event share, on the server and in the browser |
| `app/lib/send-or-keep.ts` | Notices in the browser that a request got no answer, and gives the page what was typed |
| `app/lib/send-submission.server.ts` | Sends a checked event to the database, and logs a failure without anything typed; server only |
| `app/lib/send-emails.server.ts` | Sends the emails that are due, and stores and logs what became of them; server only |
| `app/lib/email-settings.server.ts` | The settings for emails, all or none; server only |
| `app/lib/review-link.server.ts` | Makes and checks the link with which the admin decides on an event; server only |
| `app/lib/review.server.ts` | Reads a sent event for the admin and stores the decision, and logs a failure without anything typed; server only |
| `app/lib/accounts-setting.server.ts` | Whether organisers can sign in; server only |
| `app/lib/sign-in-service.server.ts` | Asks Supabase Auth for codes, sessions and signing out; server only |
| `app/lib/organiser-session.server.ts` | Who is signed in during a request, and the cookie; server only |
| `app/lib/organiser-account.server.ts` | Reads, cancels, withdraws and changes an organiser's events, and deletes their account; server only |
| `app/lib/admin.server.ts` | Asks the database as the admin, and turns everybody else away; server only |
| `app/lib/use-focus.ts` | Moves the focus after an answer, and to the heading of a page that opens in place |
| `app/lib/use-review-answer.ts` | Moves the focus after an answer on the page for deciding, and remembers that an event is over |
| `app/lib/use-submission-steps.ts` | Decides which step of sending an event the open page shows, also after Back, and moves the focus |
| `app/lib/use-written-kind.ts`, `app/lib/use-free-tick.ts` | In the form for an event: keep the written kind and the buttons at the same choice, and tell whether „Безплатно“ is ticked |
| `app/lib/use-event-list.ts` | Loads more events in the browser while a parent scrolls |
| `app/lib/use-filter-changes.ts` | Applies and clears filters and follows the shortcuts without opening the page again |
| `app/lib/use-list-refresh.ts` | Loads an old list again when a parent returns to it |
| `app/lib/saved-list.ts` | Keeps the list in the browser while an event is open, and remembers the one on the screen |
| `app/lib/opened-from-list.ts` | Marks an event opened from the list, and tells a plain click from one for a new tab |
| `app/lib/use-share.ts` | Shares a page through the device's sharing, or copies its address |
| `app/lib/use-scripts-run.ts` | Tells whether scripts run, for what only works with them |
| `app/lib/log.server.ts` | Structured log entry for a failure; server only |
| `app/lib/database.types.ts` | Database types, written by `npm run db:types`; never edited by hand |
| `supabase/schema.sql` | The database's schema `public` as the migrations leave it, written by `npm run db:schema`; never edited by hand |
| `app/domain/` | What an event card holds, what an event's page holds, the IDs of elements that several parts of a page need, the calendar file of a performance, grouping cards and performances by day, what the list becomes when more cards arrive, checking page numbers, moments and event IDs from addresses, checking an event that a visitor sends and turning it into a preview, checking the reason for refusing one, reading and writing filters in an address, the colours of days and cards, which drawing an event has, checking email addresses and the email settings, turning texts into an email; shared by server and browser |
| `app/texts/` | Interface text, kept apart from code |
| `supabase/migrations/` | Database changes |
| `supabase/seed.sql` | Made-up events and the hash of the local site key, for the local database only |
| `collector/collect.ts` | One collection: the checks before it, which months, storing and the log; only the pipeline runs it |
| `collector/collection-settings.ts`, `collector/sources.ts` | Check the job's settings, and list the known sources with their records and permissions |
| `collector/source.ts`, `collector/page.ts` | What every reader gets and gives, and what they share for reading pages, dates, ages and addresses and for grouping an event's dates |
| `collector/database-error.ts` | Puts into words why a call to the database failed, for the jobs on GitHub |
| `collector/fetch-page.ts` | Gets a source's pages slowly and honestly |
| `collector/puppet-theatre.ts`, `collector/opera.ts`, `collector/theatre-sofia.ts` | Read the pages of one source each |
| `scripts/deploy.ts` | Puts the database changes and the site online, step by step; only the pipeline runs it |
| `scripts/deployment-settings.ts` | Checks the deployment's settings, and makes the configuration that is published |
| `scripts/daily-checks.ts` | The daily checks for the owner; only the pipeline runs it |
| `scripts/local-inbox.ts` | Takes and shows the site's emails at `/__inbox`; only in the development server |
| `scripts/check-site.ts` | Finds what is wrong with a built or published site |

## Data

| Store | What it holds | Owner |
|---|---|---|
| Supabase Postgres | `events`: one row per event. `event_performances`: its dated starts and ends, deleted with the event. `event_submissions`: who sent an event for approval and what was decided, deleted with the event. `site_keys`: the SHA-256 of the site's own key, one row at most. `event_emails`: which emails about a sent event are due or sent, deleted with the submission. `collection_sources`: whether each source is on, since when, and when it was last collected successfully. `source_alerts`: which emails about a quiet source are due or sent. `event_reports`: what visitors say is wrong with an event, and the email about it, deleted when the admin closes it, with the event or after 90 days. `accepted_reports`: only when reports came within the last hour, for the limit. `daily_counts`: one total for each day and kind of visit. The functions `health_check()`, `upcoming_event_cards()`, `event_details()`, `store_collection()`, `submit_event()`, `delete_old_submissions()`, `submission_for_review()`, `decide_submission()`, `decide_submission_as_admin()`, `set_site_key()`, `take_due_emails()`, `record_email_result()`, `waiting_too_long()`, `unchecked_since()`, `title_key()`, `match_key()`, `source_is_shown()`, `source_is_enabled()`, `quiet_sources()`, `take_due_alerts()`, `record_alert_result()`, `organiser_email()`, `my_events()`, `delete_my_account()`, `delete_old_accounts()`, `upcoming_event_ids()`, `report_event()`, `take_due_reports()`, `record_report_result()`, `count_visits()`, `delete_old_reports()` and the functions of the admin's pages. `blocked_senders`: whose events are refused. `site_admins`: the hash of the admin's address. The daily jobs `delete-old-submissions`, `delete-old-accounts`, `delete-old-blocks` and `delete-old-reports`, planned with the extension `pg_cron`. Supabase Auth keeps the accounts and sessions of organisers in its own schema `auth` | this repo |

Besides what the list shows, an event can hold a description, place (`venue`), address, organiser's public name and organiser's link (`organiser_url`). All five are optional. The database refuses a blank one, and a link that isn't an `http://` or `https://` address. The right to read is on the whole `events` table, so any column added to it is public: private data needs a table of its own.

Visitors and signed-in users can only read, and only published events and their performances: rights and row-level rules both enforce it. A new event is unpublished. Only the database administrator can write freely. The collection job writes through `store_collection()`, a visitor can send an event for approval through `submit_event()`, and whoever has the site's key can decide on a sent event through `decide_submission()`.

A collected event also has its `source`, its identity there (`source_key`) and the time of the last check (`checked_at`): all three or none. For the puppet theatre the identity is the show's number and the hall, for example `8103/gurko`, because an event has one place. A show in two halls is two events.

A collected event that wasn't checked for more than 3 days is marked: `upcoming_event_cards()` and `event_details()` return the last check as `unchecked_since`, by the function of that name. After more than 10 days `upcoming_event_cards()` leaves it out, while its page stays. Both are decided while reading, so they need no job. Events without a source are never marked.

`store_collection(collected_source, from_day, until_day, collected_events, accept_fewer)` stores what a source has from one Sofia day until before another. Only the role of Supabase's secret keys may call it, and that role has no other right to the events.

- It adds and updates events by source and identity, so their addresses stay. A new event is published; one that the administrator hid stays hidden.
- Coming performances in the period that aren't in the input are removed. Past ones and other events are never touched.
- An event without any performance left stays, because its address must keep working.
- At its end it notes in `collection_sources` that the source was collected, also when nothing changed. A failure undoes everything, so it doesn't count.

`submit_event(submission)` stores an event that a visitor sends, unpublished, with its performances and a row in `event_submissions`. Only visitors may call it: not signed-in users, and not the role of the secret keys. The site uses it through `sendSubmission()`.

- It returns `stored`, `repeated` when exactly the same was sent before, or `too_many` when 20 events were sent within the last hour, by all senders together. Calls wait for each other, so that several at once can't pass the limit.
- It checks everything itself, because anyone with the public key can call it without the form. Anything invalid or unknown raises `22023` and stores nothing.
- Its messages name the field and never hold what was sent, because they end up in logs.
- Texts are stored without the space around them, and with lines ended by LF.
- `event_submissions` holds the sender's email, the time of sending, a fingerprint of everything sent and, once decided, the decision. Through the public interface it can only be read and changed with the site's key, by the functions below; the administrator sees it in Supabase. `events.created_at` of a sent event is always 1 January 1970, because visitors can read that column.

`submission_for_review(site_key, wanted_id)` and `decide_submission(site_key, wanted_id, verdict, reason)` read a sent event and decide on it. The site uses them on the page behind the link in the admin's email (flow 12).

- Only visitors' role may call them, and only the right key opens them. A missing or wrong key raises `42501`, and so does any key while none is stored. The database has only the key's SHA-256, which the administrator stores or replaces with `set_site_key(key_hash)`.
- They reach only events with a row in `event_submissions`, never collected ones or those typed in by hand.
- `submission_for_review()` returns what `event_details()` gives, but with all performances, and the sender's email, the decision, the reason, whether the event is over and whether it is public now (`is_published`): the administrator can hide an event after it was approved. It returns null if there is no such event.
- `decide_submission()` returns `decided`, `already_approved`, `already_refused`, `already_withdrawn`, `over` or `not_found`. `approved` publishes the event at once, or replaces the details and dates of the event that a change is for. `refused` keeps it unpublished, with an optional reason of at most 500 characters.
- The first decision stands, also when two come at once. An event that the administrator published by hand counts as approved. An event without a date left can only be refused.
- Invalid input raises `22023` with a message that never repeats it. The table has no rules of its own, because Postgres would write the email and the reason into its log.
- `decide_submission_as_admin(wanted_id, verdict, reason)` does the same without a key, for the administrator only.

`event_reports` holds what visitors say is wrong with an event, with the state of its email; it says nothing about who wrote it. `daily_counts` holds one number for each day in Sofia and kind (`visit`, `view`, `click`). Only the functions of flows 16 and 17 reach either table.

`event_emails` holds one row for each email about a sent event, so that none is lost. Triggers on `event_submissions` add it in the same step: `review` for the admin when an event is sent, `approved` or `refused` for the sender when it is decided. The row has no address and no text, and no role of the public interface can reach the table. The site sends them (flow 11).

- `take_due_emails(site_key)` gives the site at most 10 due emails, the oldest first, with what each needs. An email for the admin never holds the sender's address. Two calls at once never get the same email.
- Taking an email already plans the next try: after 5 minutes, 15 minutes, 1, 4 and 12 hours, then every 24 hours. So a run that dies loses nothing.
- A `review` email of an event that is decided, published or over is deleted instead.
- `record_email_result(site_key, email_id, was_sent, problem)` ends the tries, or keeps a short code for the problem. Anything that isn't such a code is stored as `unknown`. A sent email stays sent.
- Both need the site's key, like the functions above.
- `waiting_too_long()` says how many emails and how many undecided events have waited for more than 6 hours, and whether the site's key is stored. Only the role of Supabase's secret keys may call it.

When events of two origins (a source, or the form) have the same title, start and address (or venue, if an address is missing), `upcoming_event_cards()` leaves out that performance of all but one: collected before sent, then the older record. `title_key()` compares titles without capitals and punctuation; `match_key()` compares places and also drops words like "ул.". It is decided while reading, so nothing is stored, and the other one appears when the first isn't public any more.

Each source has a switch, `is_enabled` in `collection_sources`, which only the admin can change, on `/admin` or in Supabase's Table Editor. While it is off, the access rule for events treats the source's events as unpublished, `store_collection()` refuses it (`KE002`), and nobody is reminded of it. The rule asks `source_is_shown()`, which is true for a source without a row. New sources start switched off.

A source that is on is quiet when its last successful collection, or being switched on if that was later, was more than 36 hours ago. `quiet_sources()` lists such sources, for the role of Supabase's secret keys only. `take_due_alerts(site_key)` plans and gives the site the emails about them: `quiet`, and `hidden` when 10 days have passed and the events left the list. Each is sent once for the same last collection, and dropped when the source is collected again. The pauses, the key and `record_alert_result()` are as for `event_emails`. No role of the public interface can reach the two tables.

`delete_old_submissions()` deletes who sent an event 30 days after the event's last date. `pg_cron` runs it inside the database every day at 02:30 UTC, and nobody but its owner may call it.

- An event that is unpublished at that moment is deleted too, with its performances. A published one stays.
- The last date is the latest end, or start if the end isn't known. Without any performance, the time of sending counts.
- The changes of an event go with its submission, also one that still waits.
- It only looks at events with a row in `event_submissions`, so collected events and those typed in by hand are never touched.
- `cron.job_run_details` lists each run. `docs/deployment.md` tells the owner where to look.

`my_events()`, `my_event()`, `manage_my_event()`, `change_my_event()` and `delete_my_account()` are for organisers, with the role `authenticated`. All ask `organiser_email()` first, which gives the proven address and raises `42501` for everybody else: the session must have begun with a code, not with a password, and must still exist.

- An organiser's events are those in `event_submissions` with their address, without regard to capitals. No link between accounts and events is stored.
- `my_events()` gives title, category, next date, state (`waiting`, `published`, `cancelled`, `hidden`, `refused`, `over`) and reason, for as long as the submission is stored, and whether a change waits or was refused last. The state comes from `event_state()`, as in `my_event()` and the admin's pages: one rule for all of them. `my_event(wanted_id)` gives one of them with everything that is public about it. Neither gives changes as events, or what was withdrawn.
- `manage_my_event(wanted_id, step)` does `cancel`, `restore` or `withdraw` at once. `events.cancelled_at` keeps an event off the list, while its page stays. `withdraw` is for what waits: the event itself, or a change of it.
- `change_my_event(wanted_id, submission)` stores a change as a sent event of its own, with `event_submissions.changes_event`. It goes through the same checks and limit as `submit_event()`. At most one waits for each event, and triggers keep it from ever being public itself. Once it is decided or withdrawn, its details are kept no longer than those of any sent event.
- `delete_my_account()` deletes the account, the submissions, and the events that aren't published.
- `delete_old_accounts()` runs every day at 02:40 UTC. It deletes accounts without a visit for 24 months, addresses that weren't confirmed within a day, and what the sign-in service logged more than 30 days ago.
- The sign-in service names each address in `auth.audit_log_entries`. The trigger `forget_deleted_account` on `auth.users` removes those entries with the account, however it is deleted.

The functions whose names start with `admin_` are for the admin, also with the role `authenticated`. Each calls `check_admin()` first: `42501` as above, and `KE003` for an organiser who isn't the admin. `site_admins` holds the SHA-256 of the one address; `set_site_admin()` stores it, for the deployment only.

- `admin_show_event()` hides an event or shows it again through `is_published`, which collecting never touches. It publishes nothing that waits or was refused.
- `admin_block_sender()` puts the sender of an event into `blocked_senders` and refuses what waits from there. The trigger `refuse_blocked_sender` refuses what comes later, before it is stored; the sender gets the usual email, at most one a day, the admin none. When a block ends, the refused events can be sent again. `delete_old_blocks()` ends a block after 12 months, every day at 02:50 UTC.
- `admin_switch_source()` switches a source on only if `has_permission` is set in `collection_sources`. It follows `permittedOn` in `collector/sources.ts`.

`upcoming_event_cards(as_of, page_size, page_offset, …filters)` chooses, groups and sorts the cards of the event list. `fetchEventPage()` in `app/lib/events.server.ts` reads it 25 cards at a time, asking for one more to learn whether there are more. The home page and `/upcoming-events` use it through `loadEventPage()`.

- It returns one row per card: an event on one Sofia day, with its performances that haven't ended at `as_of`. A performance without a known end leaves when it starts, and one that runs past midnight stays under the day it started.
- Cards are sorted by day, earliest remaining start, title in Bulgarian order, then event ID.
- Six optional filters: `on_weekdays`, `at_times`, `for_age`, `in_categories`, `in_area` and `price_limit`. Day and time apply to each performance, by its start in Sofia, so a card holds only those that fit. Null or an empty array allows everything.
- An event that doesn't state its ages, area or price isn't ruled out by a filter on that detail. It has `is_match` false and comes after all matches.
- It returns at most 100 cards a call, and runs with the caller's rights, so unpublished events stay hidden.

`event_details(wanted_id, as_of)` reads one event for its own page. The site uses it through `loadEventDetails()`.

- It returns one row with the event's details, or none for an unknown or unpublished event: it runs with the caller's rights too.
- `performances` holds those that haven't ended at `as_of`, earliest first, by the same rule as the list; a database test compares the two functions.
- `last_performance` is the one with the latest start, or null when the event never had a date.

Rules that decide what is on a page live in database functions like these, because only the database can cut the list at an exact number of cards, and the list and the event page must agree on what is still to come. Rules that need no stored data are plain functions in `app/domain/`.

## Integrations

| System | Protocol | Contract file |
|---|---|---|
| Supabase | HTTPS through `supabase-js` | `supabase/migrations/` |
| Supabase Auth | HTTPS: four requests under `/auth/v1/` | `app/lib/sign-in-service.server.ts`; ADR 0004 |
| Resend | HTTPS: one POST with JSON for each email | `app/lib/send-emails.server.ts`; ADR 0003 |
| Sofia Puppet Theatre | its web pages, once a day | `docs/sources/sofia-puppet-theatre.md`; made-up copies of the pages in `tests/sources/` |
| Supabase and Cloudflare, during a deployment | their command-line tools, `supabase` and `wrangler` | `scripts/deploy.ts` |

## Checks

On every pull request:

| Workflow in `.github/workflows/` | Job | What it runs |
|---|---|---|
| `aidd-checks.yml` | `build-and-test` | `npm run verify` |
| `aidd-checks.yml` | `openspec-validate` | checks the specs and changes |
| `project-checks.yml` | `database` | reserves the database's ports and starts a new local Supabase, then `npm run verify:db`, which also compares the generated types and schema with the database; two machines each run half of the test files |
| `project-checks.yml` | `browser` | installs Chromium, then `npm run verify:browser`; keeps Playwright's traces for 7 days if it fails |
| `project-checks.yml` | `built-site` | `npm run verify:built`: builds the site, serves the build with a stand-in database and runs `checkSite()` on it |

Before every deployment, `deploy.yml` runs `npm run verify` and all jobs of `project-checks.yml` again, on the code of `main`.

All workflows have read-only access to the repository. The checks need no secrets. Only `deploy.yml`, `collect.yml` and `daily-checks.yml` have any.

## Deployment

- Runtime: Cloudflare Workers, configured in `wrangler.jsonc`
- Environments: local, and one trial site online, at a `workers.dev` address with a random part. Anyone who has the address can open it. The first merge with `deploy.yml` creates it
- Config and secrets: `.env` locally. Online, the site has Cloudflare secrets, which each deployment sets: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and the email settings of flow 11, which are `off` on a site without emails, and `ORGANISER_ACCOUNTS` and `SITE_LISTED`, plain variables at GitHub. A listed site may have its own domain, which the script then enters as the only address. The deployment's own six settings, its four optional ones for emails (`SITE_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_EMAIL`) and `SUPABASE_COLLECTOR_KEY` of the collection job and the daily checks are secrets of the GitHub repository
- Setup and everyday tasks: `docs/deployment.md`

`.github/workflows/deploy.yml` starts when `main` changes, or by hand for `main`. There is one run at a time, and a run in progress finishes. After the checks, the job `deploy` builds the site and runs `scripts/deploy.ts`, the only step that gets the secrets. It stops at the first failure:

1. Check the settings. An address that isn't HTTPS on `workers.dev`, or has no random part of at least 16 characters, is refused. So are email settings that are incomplete or wrong, and the public `SITE_KEY` of `.env.example`; having none of them is fine.
2. Apply the missing migrations with `supabase db push`.
3. Store the SHA-256 of `SITE_KEY` with `supabase db query`, so that only this key works, or delete the stored one if there are no email settings.
4. Publish the site with `wrangler deploy`. Wrangler keeps secrets that it isn't given, so email settings that aren't there are published as `off`, which the site takes as not set. `SITE_URL` is the address in `PREVIEW_URL`.
5. Wait ten seconds, because Cloudflare may still serve the previous version, then check the site online with `checkSiteUntilFine()`, again and again for about a minute until nothing is wrong.

- **The database changes before the site**, so the previous version runs on the new database for a moment, or for longer if a later step fails. Each migration has to keep that version working.
- **A failure before step 4 leaves the previous version online.** If the key was replaced, that version can't send emails or take decisions until a deployment succeeds. When step 5 fails, the new version is already online.
- **The address is only in the secret `PREVIEW_URL`.** The Worker's name is its first part. `wrangler.jsonc` turns public addresses off, so running Wrangler by hand gives none; the script turns on the secret one in a copy of the built configuration. Versions get no address of their own.
- **Cloudflare's logs keep addresses without what comes after `?`** (`redact_query_string` in `wrangler.jsonc`), because the address of a filtered list holds a child's age.
- **The deployment's log shows no secrets.** The script replaces them, and the parts of the address, in what the tools print.
