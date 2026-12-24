## 1. Findable

- [x] 1.1 Listing rule and settings, tests first: `app/domain/listing.ts`; `SITE_LISTED` in the Worker, `scripts/deployment-settings.ts`, `scripts/deploy.ts` (own domain, refused without emails) and `scripts/check-site.ts`; the variable in `deploy.yml`
- [x] 1.2 `/robots.txt`, `/sitemap.xml`, fixed addresses, structured data and texts for shared links, with the first part of the migration (`upcoming_event_ids`), tests first

## 2. Reports and counting

- [x] 2.1 Database for reports and counts with rules for who may do what, tests in `tests/db/` first
- [x] 2.2 Form for reporting, email to the admin, open reports on the admin's page, tests first, also in the browser
- [x] 2.3 Counting of views, visits and clicks, numbers on the admin's page, tests first, also in the browser

## 3. Texts

- [x] 3.1 Terms, privacy notice, links to them; `docs/architecture.md`, `docs/deployment.md` with the steps for the launch, `AGENTS.md`

## 4. Final check

- [x] 4.1 `npm run verify`, `verify:db`, `verify:browser`, `verify:built`; a real run at phone size, also as a listed site; decisions in `design.md`

## Workflow follow-up

- Done: final review with `/aidd:review-pr`. One blocking finding (HTTPS on an own domain) and three others were fixed on this branch.
