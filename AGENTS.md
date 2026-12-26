# AGENTS.md: kids-events

Instructions for AI coding agents working in this repository. Keep this file short: every line should prevent a real mistake.

## What this app is

A public website where parents in Sofia find events for children up to 12, on a phone and without an account. Events are collected every day from official sources that are switched on: the Sofia Puppet Theatre, and once they agree the Sofia Opera and Theatre Sofia. Anyone can also send an event through a form; it becomes public only when the admin publishes it, through the link in an email or in Supabase, and the sender gets the result by email. Emails are optional: without their settings the site sends none. Organisers can sign in with a code by email, see their events, cancel them and send changes for approval, once a setting switches that on. Today it has a home page that lists upcoming events and filters them, a page for each event with a calendar file for each date, the form with a preview and a confirmation, a page where the admin decides on a sent event, pages for an organiser's account and events, a form for reporting a mistake, a page where the admin hides events, blocks senders, switches sources, and sees reports and visit counts, terms, a privacy notice, and a health check. Merging to `main` puts it online, at a secret address that search engines are told not to list until the setting `SITE_LISTED` opens it. See `docs/product/brief.md` and `docs/product/roadmap.md`.

## Toolchain

- Node 24 or newer (`engines` in `package.json`). Package manager: npm.
- TypeScript, React with React Router (framework mode, server rendering), Vite, Tailwind CSS, Cloudflare Workers, Supabase, Vitest, Playwright. Reasons and version limits: `docs/adr/0001-tech-stack.md`.
- Don't add or upgrade dependencies unless the task says so. TypeScript stays on 6.0 and the Cloudflare Vite plugin on 1.x until the ADR's conditions are met.
- Workers is not a full Node.js server: check that a library supports it before proposing it.

## Commands

```bash
npm ci                                # install exactly what the lockfile says
npm run verify                        # VERIFY COMMAND: lint, type check, tests, build
npm test -- <file>                    # one test file
npm run verify:db                     # database tests; needs the local database running
npm run verify:browser                # browser tests; needs Chromium: npx playwright install chromium
npx playwright test <file> --timeout=20000   # one browser test file, while it is expected to fail
npm run parallel -- test              # all of npm test in several copies side by side; the first run installs them
npm run parallel -- browser           # all browser tests in the same way
npm run verify:built                  # builds the site and checks the build; needs neither Docker nor .env
npm run dev                           # run locally, http://localhost:5173
npm run db:start                      # start the local database (needs Docker)
npm run db:reset                      # rebuild it from the migrations; deletes local data
npm run db:stop                       # stop it
npm run db:types                      # rewrite app/lib/database.types.ts from the local database
npm run db:schema                     # rewrite supabase/schema.sql the same way; run both after a migration and commit them
npx supabase migration up             # apply new migrations and keep local data
openspec validate --all --strict      # check specs and in-progress changes
```

- Running locally with a database also needs `.env`, copied from `.env.example`. The verify command needs neither.
- No npm command deploys: only the pipeline does, after a merge to `main` (`docs/deployment.md`). Never run `scripts/deploy.ts` or `wrangler deploy` unless the user asks for a deployment.
- Locally, emails go to http://localhost:5173/__inbox (`scripts/local-inbox.ts`), never to real people. Never put a real `RESEND_API_KEY` in `.env`. The codes for signing in come from the local database: http://localhost:54324.
- `collector/collect.ts` calls a real source and the online database, and `scripts/daily-checks.ts` asks the online database whether emails are stuck or a source is no longer collected. Only the pipeline runs them.

## Project layout

```
app/routes.ts          list of addresses; every new route is added here
app/routes/            pages and endpoints: thin, no business rules
app/components/        parts of a page that only display what they are given
app/lib/               shared code; files ending in .server.ts never reach the browser
app/domain/            types and rules that need no database, used by server and browser
app/domain/listing.ts  the pages that search engines may list; a new public page is added here
app/texts/             interface text in Bulgarian, kept apart from code
app/drawings/          the drawings on cards and event pages
app/scene/             the drawing of Sofia that opens the home page
app/fonts/             the site's fonts and their licence
workers/app.ts         entry point on Cloudflare Workers; sets the headers of pages and endpoints
public/_headers        headers of the built files, which don't pass through the Worker
supabase/migrations/   database changes
supabase/schema.sql    the database as the migrations leave it; generated
collector/             the daily job that collects events; reads pages with fixed rules, no AI
scripts/               deployment, the check of a built site, the daily checks for the owner, the local inbox, helpers behind npm commands
tests/                 automated tests, *.test.ts; browser tests are tests/browser/*.spec.ts
docs/product/          brief and roadmap
docs/architecture.md   how the parts fit together today
docs/design.md         how the site looks: colours, fonts, corners, drawings
docs/deployment.md     the owner's guide to putting the site online and collecting events
docs/sources/          what each source allows; no source is collected without a record and its permission
docs/adr/              architecture decisions; do not reverse these without a new ADR
openspec/specs/        how the app behaves today, one capability per area
openspec/changes/      proposed changes in progress
```

Business rules: those that decide what is on a page live in database functions (`supabase/migrations/`), such as `upcoming_event_cards`. Those that need no stored data are plain functions in `app/domain/`.

## How we work

1. **Behaviour is defined in `openspec/specs/`.** Read the relevant spec before changing behaviour. If the spec and the code disagree, stop and ask.
2. **Pick the path** from the table in `CLAUDE.md`. Roadmap slice names are used as OpenSpec change names.
3. **Write a failing test first**, then make it pass.
4. **Run what the test budget asks for before you say you are done**, and look at the pull request's pipeline. Fix every failure yourself. Failures that also exist on `main` are the exception: prove it and report them as blocked.
5. **Keep changes small.** One task per commit, one change per PR. Commit messages: `<TICKET>: <what changed>`, or `NOKEY: <what changed>` without a ticket.

## Coding rules

- TypeScript in strict mode. No `any` and no `@ts-ignore` without a comment saying why.
- **Check permissions on the server, in every action and endpoint.** Hiding a button is not access control.
- Every table has row-level access rules that deny by default.
- Check all input on the server with a function in `app/domain/` that accepts only what it knows, such as `parseSubmission()` or `parseFilters()`. There is no schema library; adding one needs an ADR.
- Keep secrets and database code on the server, in `.server.ts` files. Never give a secret the `VITE_` prefix: Vite puts those in the browser code.
- Interface text goes in `app/texts/`, not in components.
- Before you change how a page looks, read `docs/design.md`.
- Database changes go through a migration file. Never edit a migration that has been applied elsewhere.
- To change a database function, copy its current version from `supabase/schema.sql`, not from an old migration.
- A migration must keep the previous version of the site working: a deployment changes the database first, and the old site runs on it until the new one is published.
- Never log personal data.

## Test budget

This is a test project: speed matters more than complete coverage. This section decides how much to test and what to run.

- **Full tests only for** access rights, personal data, deleting, publishing, and the collection job.
- **Everything else:** one test for each main behaviour. No tests for wording, colours, sizes or single screen widths.
- **Browser tests:** at most one or two for each user flow.
- **Locally, run only** the test files that the change concerns, plus `npm run lint` and `npm run typecheck`. The full, browser, database and built-site suites run in the pull request's pipeline. This also replaces the full run after the last task.
- **Never break code on purpose** to prove a test, whatever `CLAUDE.md` says about it.

## Testing rules

- **Tools:** Vitest for `tests/**/*.test.ts`, Playwright for `tests/browser/*.spec.ts`. There is no component-testing or mocking library.
- **How existing tests work:** the tests start the real app with Vite in Cloudflare's local runtime and check real HTTP responses. The database is a local stand-in, so `npm test` needs no Docker, `.env` or network. New tests use `tests/stand-in-database.ts`, which also records what the app asked for and can be made unreachable. Start the app once per file. A server that a test opens takes its port from `tests/safe-port.ts`, because `fetch` and Chrome refuse some ports.
- **Database tests** are in `tests/db/` and run with `npm run verify:db` against local Supabase, not with `npm test`; `npm run verify` must stay usable without Docker. They read and write through `supabase-js` as a visitor or signed-in user, and set up data as administrator with the helpers in `tests/db/database.ts`. They remove their own records and never reset the database.
- **Browser tests** are in `tests/browser/` and run with `npm run verify:browser` in phone-sized Chromium, not with `npm test` or `npm run verify`. Import `test` from `tests/browser/app-test.ts`: it starts the real app with the stand-in database, so they need no Docker or `.env`, and it fails a test on any browser error. No fixed waits and no automatic retries.
- **Tests of the built site** are in `tests/built/` and run with `npm run verify:built`, not with `npm test` or `npm run verify`. Only they see `public/_headers`: the development server ignores it.
- Rules in `app/domain/`: unit tests without the framework or network. Rules in database functions: `tests/db/`.
- Every permission rule: a test that the wrong user is refused.
- Main user flows: end-to-end tests, few and stable, as browser tests.
- Event sources: test against saved sample pages in `tests/sources/`, never live sites. They keep the source's structure and encoding (`windows-1251` for the puppet theatre, so not every editor can change them), with made-up titles, texts and people.
- Do not weaken, skip or delete an existing test to make the build pass. If a test seems wrong, stop and ask.

## Never

- Never change migrations already applied, authentication, CI pipeline files, `.claude/`, `CODEOWNERS` or `openspec/config.yaml` unless the task explicitly says so. These are Tier 3 changes.
- Never edit `openspec/specs/` by hand.
- Never commit secrets or real personal data, including in tests and seed data.
- Never push to `main`.
- Never change hosted settings or secrets, or touch a hosted database, unless the user asks for exactly that.

## Known pitfalls

- `vitest.config.ts` is separate from `vite.config.ts` on purpose: the tests start the app themselves. Don't merge them.
- If you edit a migration after applying it locally, your database keeps the draft, and `supabase/schema.sql` gets it too. Only the pipeline notices.
- After changing `wrangler.jsonc`, run `npm run typecheck`: it regenerates `worker-configuration.d.ts`, which is not committed.
- Without `.env`, the build warns about missing secrets. That is expected.
