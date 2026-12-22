# Proposal: private-preview

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 3, because it adds deployment, secrets and a pipeline that changes the online database.
- **Roadmap slice:** 3, `private-preview`

## Why

The site runs only on the owner's computer. The owner can't use it on a phone as a parent would, and sharing can't be tried at all, because browsers allow it only over HTTPS. Slices 4, 6 and 7 also need a site that is online.

## What Changes

**The site goes online**
- It gets a free HTTPS address at `workers.dev`, with a long random part that can't be guessed. The owner chose this over a login: **anyone who has the address can open the site.**
- Every answer tells search engines not to list it.
- Following a link to an organiser or to Google Maps doesn't tell them the address, as it would today.
- Every page says that this is a trial version with made-up events.
- Browsers keep the site's own script and style files, so that later visits load faster.

**Deployment**
- Every merge to `main` runs all checks again. If they pass, it updates the online database, loads the sample events with fresh dates, publishes the site and checks that it works. The owner can also start this by hand.
- If a step before publishing fails, the previous version stays online.
- **`npm run deploy` is removed.** Today it would publish the site from the owner's computer at the guessable name `kids-events`.

### Not in this change

- A login, or different rights for different visitors.
- An own domain, being found by search engines, and removing the trial settings: slice 12.
- Real events: slice 4. The notice and the online samples go when real events arrive.
- A separate copy of the site for each pull request.
- Automatic return to the previous version, and backups. The online data can be made again at any time.

## Capabilities

### New Capabilities

- `site-publishing`: how the site is put online, who can find it, and what it tells visitors, search engines and other sites about itself.

### Modified Capabilities

None. What the list and event pages do stays the same.

## Impact

- **Code:** `workers/app.ts`, the page shell, one Bulgarian text, `wrangler.jsonc`, `package.json` scripts, and new files in `public/`, `scripts/` and `tests/`.
- **Pipeline.** Approving this proposal approves these edits: a new `.github/workflows/deploy.yml`, and `project-checks.yml` can also be started by it and gets one more job. `aidd-checks.yml` stays as it is.
- **Contracts:** no address or field changes. Removing `npm run deploy` affects only people working in this repo.
- **Online database:** the seven existing migrations run there for the first time. This change adds none.
- **Dependencies:** none added. The pipeline uses the Wrangler and Supabase tools already in the lockfile.
- **Outside services:** Cloudflare Workers and Supabase, as decided in ADR 0001. The free plans are enough for the preview.
- **Baseline:** not needed. Nothing that exists has its behaviour described elsewhere and changed here.
- **Existing tests:** none should have to change. If one contradicts this plan, work stops and the owner is asked.
- **Documents:** a new `docs/deployment.md`, and updates to `docs/architecture.md`, `README.md` and `AGENTS.md`. `docs/product/roadmap.md` gets two reminders under "Technical work inside the slices": remove the samples and the notice in slice 4, and the search engine and address settings in slice 12.
- **Other repos:** none.

## Assumptions to confirm in review

- **The notice reads "Пробна версия. Събитията са измислени."** It is on every page, also locally, so that it can't be forgotten online.
- **Each merge deploys without asking again.** GitHub's free plan has no approval step for private repositories.
- **The samples cover six weeks.** Each deployment renews them. After six weeks without one, the list is empty until the owner starts a deployment by hand.
- **Supabase pauses a free project after about a week with little use**, and warns by email first. The site then shows its error page until the owner resumes the project with one click. We accept this until slice 4, which uses the database regularly.
- **A changed address is the way to shut people out.** If the address spreads, the owner sets a new one and deletes the old site, as described in `docs/deployment.md`.

## Open questions

None.

## What the owner sets up before merge

About half an hour, once. `docs/deployment.md` will give each step. Only the owner handles these values; they go straight into GitHub and never into chat or the repo.

1. A Supabase project in the **Frankfurt** region. The region can't be changed later.
2. A Supabase access token limited to that project. No database password is stored.
3. A Cloudflare API token for this one account, made from Cloudflare's template for deploying Workers. The template probably also allows some related services, which we don't use.
4. The random address, made with a command from the guide.
5. These values as secrets of the GitHub repository.

## Manual checks before merge

- All secrets are set. Otherwise the first deployment fails, and nothing goes online.
- All checks on the pull request are green, including the new one for the built site.

## Manual checks after merge

The pipeline can only deploy from `main`, so these can't be done earlier:

- The first deployment is green.
- On an iPhone and an Android phone, open the address: share an event through the phone's own menu, add a date to the calendar and open directions.
- Open an event, reload it, lose the connection and go back: see whether the list is still there.
