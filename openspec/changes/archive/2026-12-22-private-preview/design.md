# Design: private-preview

## Context

See `proposal.md` for the reasons. What shapes the approach:

- `workers/app.ts` passes every request to React Router. Cloudflare serves the files in `build/client` before this code runs, so what the Worker adds to its answers doesn't reach them.
- Without a rule of our own, Cloudflare serves these files with `max-age=0, must-revalidate`. A file named `_headers` changes that for files, but not for the Worker's answers.
- `npm run deploy` uses the name in `wrangler.jsonc`, `kids-events`, and would create a guessable public address.
- The repository is private, on GitHub's free plan: no environments, no approval step and no protected branches. Checks run only on pull requests, so a red `main` is possible.
- The Supabase and Wrangler tools are in the lockfile. Migrations revoke all rights before granting any, so the access rules don't depend on a hosted project's defaults.

## Goals / Non-Goals

**Goals:** safe without anybody remembering a setting; the same checks before and after publishing; as little as possible that only the pipeline can run.

**Non-Goals:** keeping out people who have the address; several online copies; deployments without interruption of the database.

## Decisions

### 1. The trial settings are fixed in the code, not switched on by a setting

`workers/app.ts` adds two headers to every answer: `X-Robots-Tag: noindex, nofollow` and `Referrer-Policy: same-origin`. The notice is in `Layout` in `app/root.tsx`, so error pages have it too, with its text in `app/texts/bg.ts`. All three are always there, also locally and in tests.

- **Why:** the site stays a trial until launch. A setting that is forgotten would open it silently; code that has to be removed can't be forgotten that way. The roadmap gets the reminders.
- **`same-origin`** sends nothing to other sites, while links inside the site work as before. Today's browser default tells another site the host name, which is the secret here.
- **No `robots.txt`:** if it forbade reading, search engines would never see `noindex`, and could still list an address they found elsewhere.
- **Alternatives:** Cloudflare Access with a login by email, or a shared password. Offered to the owner, who chose the secret address.

### 2. A `_headers` file for the site's own files

`public/_headers` is copied into the build. It gives all files the same two headers, and `/assets/*` also `Cache-Control: public, max-age=31536000, immutable`. Vite puts a hash of the content into those names. The icon has no hash and keeps the short default.

This probably fixes one of the known limits of `event-details`: going back without a connection after reloading an event page, because the list's code is then still in the browser. It is a manual check, not a promise. The other limit, a first tap without a connection, stays.

### 3. The address is one secret, and everything else follows from it

The secret `PREVIEW_URL` holds the full address, `https://<name>.<account>.workers.dev`. The Worker's name is its first part, so the two can't disagree. `scripts/deploy.ts` accepts it only if it is HTTPS, ends in `.workers.dev` and its name ends in at least 16 hexadecimal characters, at least 6 of the last 16 different, so that `0000000000000000` is refused. `docs/deployment.md` gives a command that makes 20.

- `wrangler.jsonc` gets `"workers_dev": false` and `"preview_urls": false`, so running Wrangler by hand gives no public address. The script writes a copy of the built configuration with the real name and `workers_dev: true`, and publishes that. `preview_urls` stays off: it would give every version its own address.
- HTTPS needs no code: browsers never open a `.dev` address without it.
- GitHub hides a secret's exact value in logs, but not parts of it. The script therefore also asks GitHub to hide the name and the host.
- **Alternative:** the name in `wrangler.jsonc`. Simpler, but the address would be in the repository's history for good.

### 4. One script does the deployment; the workflow only starts it

`scripts/deploy.ts` runs the steps in order and stops at the first failure:

1. Check that every setting is there and the address is allowed.
2. `supabase db push --yes --remote=<project>`: applies the missing migrations.
3. `supabase db query --yes --remote=<project> -f supabase/seed.sql`: renews the samples.
4. `wrangler deploy` with the configuration from decision 3. The Worker's two secrets go along in a temporary JSON file outside the repository, which is deleted afterwards, also after a failure.
5. Check the online site (decision 5).

- **No settings from `.env` files.** Both tools read them from the folder they work in. Wrangler gets an empty one instead, and the Supabase tool works in a temporary copy of `supabase/` without hidden files.
- **Why a script:** the order and the stopping are requirements, and a workflow file can't be tested before it is on `main`. The script takes the function that runs a command as a parameter, so tests can check order, stopping and what is printed without touching anything online.
- Node 24 runs TypeScript directly, so no build step or tool is needed. The command-line tools are started from `node_modules`, as in `scripts/db-types.js`.
- `db push --include-seed` is not used: it is meant for loading a seed once, and we need fresh dates each time. The seed file replaces only IDs that start with `5eed0000-`, in one statement, so a failure leaves the earlier samples.
- **Migrations go first**, so the old site runs for a moment on the new database. Each migration must therefore keep the previous version working. `AGENTS.md` gets this rule.
- **Repeating is safe.** Every step gives the same result the second time.

### 5. One check for the built site, before and after publishing

`scripts/check-site.ts` has `checkSite(url)`, which returns a list of what is wrong. It asks for the health check, the home page, the first event on it, an unknown address and one script file, and checks what the spec's last requirement names. After publishing it waits ten seconds, because the previous version may still answer, and then repeats for up to one minute, because a new address can take a moment to work.

- **After publishing**, step 5 of the deployment uses it on the online site.
- **On pull requests**, a new command `npm run verify:built` uses it on the real build, served by `vite preview` with the stand-in database from `tests/stand-in-database.ts`. This is the only place before `main` where `_headers` can be tested, because the development server doesn't use it. It has its own Vitest configuration, like `verify:db`, and needs neither Docker nor `.env`.

### 6. The pipeline

New `.github/workflows/deploy.yml`:

- **Starts** on a push to `main` and by hand (`workflow_dispatch`). A run for any other branch does nothing.
- **Jobs:** `verify` runs `npm run verify`; `checks` calls `project-checks.yml`, which gets `workflow_call` as a second way to start and a new job `built-site`; `deploy` needs both.
- **One at a time:** a `concurrency` group for the workflow, without cancelling. A run in progress finishes. Of several waiting runs only the newest remains, which contains the others.
- **Rights:** read access to the repository. Only the `deploy` job gets the secrets, and only its one step.
- **Database ports:** the `database` job reserves them before it starts the database. On this change's pull request, one was already taken, which would also have stopped a deployment.
- **Actions:** only GitHub's own `checkout` and `setup-node`, as in the other workflows.

`aidd-checks.yml` is managed by AIDD and stays unchanged, so `verify` is repeated here instead of called.

| Secret in GitHub | Used for | Rights |
|---|---|---|
| `PREVIEW_URL` | address and name | – |
| `CLOUDFLARE_ACCOUNT_ID` | publishing | – |
| `CLOUDFLARE_API_TOKEN` | publishing | this account only: Cloudflare's template for deploying Workers, probably with some related services |
| `SUPABASE_PROJECT_REF` | choosing the project | – |
| `SUPABASE_ACCESS_TOKEN` | migrations and samples | this project only: read and change the database, read the project and its connection settings |
| `SUPABASE_PUBLISHABLE_KEY` | the site's database access | an anonymous visitor's |

The site's `SUPABASE_URL` is made from the project's ID. No database password and no privileged Supabase key is stored anywhere.

## Personal data

None is stored or shown. The samples are made up. Cloudflare and Supabase see visitors' IP addresses as any host does; our own log entries contain no personal data, as before.

## Risks / Trade-offs

- **[The address spreads: a shared event and a calendar file contain it]** → Accepted by the owner. There is nothing private behind it. `docs/deployment.md` says how to change it.
- **[Someone takes the events for real]** → The notice is on every page.
- **[A bad migration on the online database]** → The database job applies all migrations to an empty database first. The online data can be made again. This must be thought through anew before slice 4 puts real events there.
- **[Old and new code meet during a deployment]** → Migrations only add. A page opened before a deployment may ask for a script file that is gone; React Router then reloads the page.
- **[A pull request could change a workflow to read the secrets]** → Only the owner has write access. The tokens are limited to one Supabase project and one Cloudflare account.
- **[Publishing works but the check fails]** → The new version is already online. The run is marked as failed, GitHub notifies the owner, and the way back is below.
- **[The check gets its answers from the previous version]** → It waits ten seconds first, but doesn't prove which version answered. If a new version takes longer to be in use, a run can be green although that version is broken.
- **[Supabase pauses the project]** → See the proposal's assumptions. `/health` and the error page show it.
- **[The first real run is after the merge]** → Everything except the calls to Cloudflare and Supabase is tested before. If it fails, nothing or only the samples are online, and a fix goes through a new pull request.

## Migration Plan

1. The owner sets everything up as in `docs/deployment.md`, before the merge.
2. The merge starts the first deployment. It creates the Worker and fills the empty database.
3. The owner does the proposal's manual checks.

**Existing data:** none online, so nothing needs migrating.

**Rollback**
- **Site:** revert the change on `main` through a pull request, or for a quick return choose the previous version in Cloudflare's dashboard. The next deployment replaces that again.
- **Database:** an applied migration isn't undone; a new one corrects it. While there are only samples, the project's database can also be emptied and filled again by a deployment.
- **Taking the site offline:** delete the Worker in Cloudflare's dashboard.
- **Secrets:** delete the tokens in Cloudflare and Supabase; the pipeline then stops at step 2 or 4.
