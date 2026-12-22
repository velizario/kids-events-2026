# Tasks

The scenarios are in `specs/site-publishing/spec.md`; "decision N" is in `design.md`.

## 1. What the site says about itself

- [ ] 1.1 Every answer of the Worker says that it must not be listed and that the address must not be passed on (decision 1). Failing tests first, in `tests/site.test.ts`, for "Pages and data", "Error page" and "Link to the organiser": the home page, an event page, a calendar file, `/upcoming-events`, `/health`, a 404 and a 503 have both headers, and keep their status and other headers. Add them in `workers/app.ts`. Verify: `npm test`. Commit: `NOKEY: Keep the site out of search engines`
- [ ] 1.2 Every page shows the notice (decision 1). Failing tests first, for "Shared event" in `tests/site.test.ts` (home page, event page, 404 and 503, in the HTML from the server) and "Narrow phone" in `tests/browser/` (320 pixels, a page with a list and an event page). Add the text "Пробна версия. Събитията са измислени." to `app/texts/bg.ts` and show it in `Layout` in `app/root.tsx`. Verify: `npm test`, `npm run verify:browser`. Commit: `NOKEY: Say that the events are made up`

## 2. Checking the built site

- [ ] 2.1 `checkSite()` finds what is wrong with a site (decision 5). Failing tests first, in `tests/check-site.test.ts` against a small local server, for "Working site", "Site can't reach its database" and "Protection is missing": also a home page without events, a missing referrer rule, a script file that can't be kept, a site that never answers, and one that works only at the second try. No message contains the address. Verify: `npm test -- tests/check-site.test.ts`. Commit: `NOKEY: Check a published site`
- [ ] 2.2 The site's own files get their headers (decision 2). Add `npm run verify:built` with its own Vitest configuration: it builds, serves the build with `vite preview` and the stand-in database, and runs `checkSite()`. See it fail for "The site's own files" and "Script file", then add `public/_headers`. Also test "Page", and that the icon has the two headers but isn't kept for a year. `npm test` must not run these tests. Verify: `npm run verify:built`, `npm test`. Commit: `NOKEY: Let browsers keep the site's files`

## 3. Deployment

- [ ] 3.1 The deployment knows its settings and refuses unsafe ones (decision 3). Failing tests first, in `tests/deploy.test.ts`, for "Address that could be guessed" and "Missing setting", and for the configuration that is published: the name from the address, `workers_dev` on, `preview_urls` off, everything else as built. Create these functions in `scripts/`. Set both to `false` in `wrangler.jsonc`, and remove `npm run deploy` from `package.json`. Verify: `npm test -- tests/deploy.test.ts`, `npm run typecheck`. Commit: `NOKEY: Refuse a guessable address`
- [ ] 3.2 `scripts/deploy.ts` runs the steps in order and stops at the first failure (decision 4). Failing tests first, in `tests/deploy.test.ts` with a stand-in for running commands, for "Nothing new for the database", "Database change fails" and the log without secrets: the order, the exact commands, stopping after each step that can fail, the temporary file with the Worker's secrets being deleted also after a failure, and no secret, address or part of it in what is printed. Nothing online is called. Verify: `npm test -- tests/deploy.test.ts`. Commit: `NOKEY: Deploy in safe steps`
- [ ] 3.3 The samples can be renewed again and again. Regression checks in `tests/db/sample-events.test.ts` for "Second deployment" and "Other events", only where they aren't covered yet; they are expected to pass at once. Correct the first lines of `supabase/seed.sql`, which say "for the local database only". Verify: `npm run verify:db`. Commit: `NOKEY: Use the samples online too`
- [ ] 3.4 The pipeline deploys `main` after all checks (decision 6). Failing test first, in `tests/deploy.test.ts`, that reads the workflow files as text, for "Pull request", "Failed check" and "Two merges close together": `deploy.yml` starts only on a push to `main` or by hand, the `deploy` job runs only for `main` and needs both other jobs, runs aren't cancelled, and no other workflow uses a deployment secret. Create `.github/workflows/deploy.yml`; add `workflow_call` and the job `built-site` to `project-checks.yml`. Leave `aidd-checks.yml` as it is. Verify: `npm test -- tests/deploy.test.ts`. Commit: `NOKEY: Deploy after every merge`

## 4. Documents

- [ ] 4.1 Write `docs/deployment.md` for the owner, who hasn't done this before: each setup step from the proposal with where to click and which rights to give, the command for a random address, the names of the six secrets, starting a deployment by hand, reading a failed one, resuming a paused database, changing the address, going back to the previous version and taking the site offline. Check each step against the current documentation of Cloudflare, Supabase and GitHub. Update `docs/architecture.md` (deployment, checks, components), `README.md` and `AGENTS.md` (commands, the deployment rule, migrations must keep the previous version working). Add the two reminders to `docs/product/roadmap.md`. Verify: each command in the guide that needs no account runs as written, and a search for `npm run deploy` finds only this change's documents. Commit: `NOKEY: Explain how the site gets online`

## 5. Final check

- [ ] 5.1 Check the whole change. Verify: `npm run verify`, `npm run verify:db`, `npm run verify:browser`, `npm run verify:built` and `openspec validate --all --strict` pass, `wrangler deploy --dry-run` accepts the configuration that the script writes, and `AGENTS.md` matches the code. Nothing is deployed. Fix what fails, and commit only if something changed: `NOKEY: Fix findings from the final check`

## Workflow follow-up

- The owner sets up the accounts and secrets before the merge.
- After approval, archive the change as the last commit on the branch.
- After the merge, the owner does the proposal's manual checks.
