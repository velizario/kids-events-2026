## Context

The site runs at a secret address and tells everybody not to list it (`workers/app.ts`, `public/_headers`). The deployment enforces both (`deployment-settings.ts`, `check-site.ts`). Emails go through queues in the database that the Worker empties (`event_emails`, `source_alerts`). The admin's page exists since `admin-controls`.

## Goals / Non-Goals

Goals: one switch for the launch; nothing about visitors is stored; the trial site stays exactly as protected as today.
Non-goals: see the proposal.

## Decisions

**One variable, `SITE_LISTED`.** `on` or `off`, a plain GitHub variable like `ORGANISER_ACCOUNTS`. It needs all email settings. Alternative: tie it to the address. Refused: moving to a domain and being listed are separate steps for the owner.

**The rule for what may be listed is one function,** `mayBeListed(url, status)` in `app/domain/listing.ts`: an allowlist of paths, status 200 only. A new page is unlisted until someone adds it. The Worker sets the header. Built files keep `noindex` in `_headers`: search engines still use them to draw a page.

**`robots.txt` forbids nothing.** A forbidden page can't tell that it must not be listed. It only names the sitemap. Neither file exists while listing is off.

**`Referrer-Policy` when listed:** `strict-origin` for other sites would also cut what this site sees of itself, so pages get `strict-origin-when-cross-origin`. The page for deciding keeps `strict-origin`.

**Own domain:** when listed, `PREVIEW_URL` may be `https://<domain>`. The published configuration then has `routes: [{ pattern, custom_domain: true }]` and no `workers.dev` address, and the Worker is called after the domain, with dashes. The name of the secret stays, so that nothing else changes.

**Sitemap from the list's own function.** `upcoming_event_ids(as_of)` calls `upcoming_event_cards()`, so both always agree, and gives one array, because the interface cuts answers after 1,000 rows.

**Structured data** is one `Event` of schema.org for each upcoming performance, made by a plain function from `EventDetails`. React Router writes it with its `script:ld+json` entry, which escapes `<`.

**Reports** have their own table and queue columns, with `report_event()`, `take_due_reports()` and `record_report_result()` as for the alerts. Not through `take_due_alerts()`: the site from before would send them as something else. No contact field: the admin checks with the source. Three open reports for an event are enough to look at it. The site's key opens `report_event()`, so nobody can go around the Worker.

**Counting** is one row per day and kind in `daily_counts`, raised by `count_visits(site_key, kinds)`. The Worker calls it in `waitUntil()` after a page was answered. A visit is a request whose `Sec-Fetch-Site` isn't this site, or without that header, whose `Referer` isn't. Clicks come from `navigator.sendBeacon()` to `/count-click`; a redirect would count without scripts too, but hides where the link leads and fails with the database. Alternative: Cloudflare Web Analytics. Refused: a script of another company, and it doesn't count clicks.

**Terms** are a draft in `app/texts/terms-bg.ts`. The guide names what a lawyer has to check, and that the postal address of the owner is missing: it isn't invented.

## Personal data

| Data | Purpose | Who sees it | Until when |
|---|---|---|---|
| What people type into a report, though asked not to | To correct a listing | The admin; Resend and Gmail with the email | Closed by the admin, at most 90 days; Resend 30 days |
| Counts | To know whether the site is used | The admin | They are not personal data |

## Risks / Trade-offs

- Visits are an estimate: a reload can count, and robots without a name do. → Good enough for the owner's targets, and it is said on the page.
- Anyone can raise the counts with a program. → They decide nothing.
- Each view asks the database once more. → After the answer, one small row.
- The filtered list isn't listed, so nobody finds "events for age 4" in Google. → Later, with pages made for it.

## Migration Plan

One migration adds the tables and functions; the old site doesn't use them. The owner switches listing on after the steps in `docs/deployment.md`.

## Open Questions

None for the build. The legal check, the domain and the postal address are the owner's.

## Decisions made while building

- **Links to terms and privacy are at the foot of the home page,** not at its top, where they would add stops before the list and push events down. The foot comes after the whole list. If wrong: move one paragraph.
- **An event without its own text is previewed by its facts** (day, time, place, ages, price) instead of the site's general sentence. One existing test about the general sentence was changed; it now covers an event without any facts. If wrong: one function.
- **Existing tests that list every link** on the home page and in the form got the new links. The assertions are otherwise the same.
- **Two existing email tests got a longer time limit** (20 s). The scheduled run now makes three calls, and Windows takes 2 s to find that nobody answers. If wrong: a slow run is noticed later in those two tests.
- **Test ports keep a distance from ports that `fetch` refuses,** because Vite takes the next port when one was just taken. It had made a test file fail by chance.
- **An event's price is offered in the structured data with the organiser's address** as the place to buy, since the site sells nothing. If wrong: one field.
- **The clicks need an `Origin` header of the site itself,** so that other pages can't raise them by accident. A program still can.
- **The notice always describes reports and counting,** also on a site without emails, which has neither. That promises no less than what happens.
- **After the review: the site leads from HTTP to HTTPS itself** and tells browsers to use only HTTPS for a year. An own domain at Cloudflare answers without encryption unless a setting there is switched on. The check after a deployment looks at it. If wrong: a domain that has to work without HTTPS can't use the site for a year.
- **After the review: a listed site needs organiser accounts,** because the admin's pages need them, and without them reports can't be closed. If wrong: one check in `scripts/deployment-settings.ts`.
- **The hourly limit of reports has a table of its own** with nothing but times, so that closing reports makes no room for more.
- **The drafts of the terms and of the privacy notice go online with the merge,** on the site that isn't listed yet, as the earlier versions of the notice did. The lawyer's check is a step before the launch. If wrong: don't merge before the check.
- **Tasks 2.2 and 2.3 are one commit,** because both change the admin's page and the stand-in database.
