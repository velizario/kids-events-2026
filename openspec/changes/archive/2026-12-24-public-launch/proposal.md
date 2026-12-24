## Why

Parents can find the site only if they were given its secret address. Before launch the site has to be findable, people have to be able to tell us that something is wrong, and the owner has to see whether anyone comes and follows the links to organisers.

## What Changes

- A setting `SITE_LISTED` decides whether search engines may list the site. It is off until the owner switches it on, and it needs the email settings. Once on, the site may have a simple address or its own domain; accounts, admin and other private pages stay unlisted.
- The site gives search engines a list of its upcoming events (`/sitemap.xml`), `/robots.txt`, a fixed address for each page and the facts of each event as structured data. Shared links show the event's title and facts.
- On each event's page a visitor can report that something is wrong. The admin gets an email and sees the report on the admin's page.
- The site counts page views, visits and clicks to organisers per day, with nothing about the visitor. The admin sees the numbers.
- A page with the terms of use, and the privacy notice also covers reports and counting. Both are drafts until the owner has had them checked.

Not in this change: buying a domain, going online, analytics by event or organiser, pictures for shared links, and registering at Google Search Console.

## Capabilities

### New Capabilities
- `event-reports`: reporting a wrong listing, and how the admin handles it
- `visit-counts`: what is counted and who sees it
- `site-terms`: the public terms of use

### Modified Capabilities
- `site-publishing`: listing by search engines depends on a setting; address, referrer and the check follow it
- `privacy-notice`: reports and counting

## Impact

- **Risk tier: 3** (deployment, database, access rules, personal data that people may type into a report)
- Database: tables `event_reports`, `daily_counts`; functions for sending, emailing and closing reports, for counting, and for the list of events.
- Code: `workers/app.ts`, `scripts/deploy.ts`, `scripts/deployment-settings.ts`, `scripts/check-site.ts`, `.github/workflows/deploy.yml` (one variable), the event's page, the admin's page, new pages `/terms` and `/events/:eventId/report`, `/sitemap.xml`, `/robots.txt`.
- Tests of the deployment and the check get a second case; the existing case stays.
- Rollback: set `SITE_LISTED` to `off` and deploy. The tables may stay.
