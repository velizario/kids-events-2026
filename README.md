# Children's events in Sofia

A website where parents in Sofia find events for their children. The home page lists the upcoming events. All events so far are made up, and every page says so.

- [Product brief](docs/product/brief.md)
- [Roadmap](docs/product/roadmap.md)
- [Tech stack decision](docs/adr/0001-tech-stack.md)
- [Principles](constitution.md)
- [Putting the site online](docs/deployment.md): setup, problems and everyday tasks, for the owner

## What you need

- Node.js 24 or newer
- Docker, running, for the local database

## Run it

```sh
npm install
cp .env.example .env
npm run db:start
npm run dev
```

The first `db:start` downloads several Docker images and can take a few minutes.

- Site: http://localhost:5173
- Health check: http://localhost:5173/health (reports whether the database can be reached)
- Emails the site sends: http://localhost:5173/__inbox
- Database screen (Supabase Studio): http://localhost:54323

Stop the database with `npm run db:stop`. Rebuild it from the migrations with `npm run db:reset`; this deletes local data.

## What you see

The home page lists the upcoming events by day, soonest first, one card for each event and day: the times, title, ages, area and price. More cards load while you scroll. Without scripts, a link leads to the next page.

A card opens the event's own page, with its dates, place, price and description. From there a parent can go to the organiser's site, get directions, add a date to their calendar or share the event.

## Sample events

The events in `supabase/seed.sql` are made up. They are only for your local database: the first `db:start` and `db:reset` load them, and nothing loads them online. Their dates are counted from the day you load them and cover the six weeks that follow.

When the dates have passed, or if your database has no events, load them again. The migration that removes them online removes them locally too, so this is also needed once after you apply it with `npx supabase migration up`:

```sh
npx supabase db query -f supabase/seed.sql
```

This replaces the earlier samples, whose IDs start with `5eed0000-`, including any changes you made to them. Your other records stay. `npm run db:reset` renews the dates too, but it **deletes all local data**.

## Emails

With the settings in `.env.example`, no email leaves your computer: the development server shows them at http://localhost:5173/__inbox until you stop it. Send an event through the form to get the first one.

- The inbox needs port 5173, because the addresses in `.env.example` name it. If something else uses that port, stop it and restart the server.
- If your `.env` is older, copy the lines from `SITE_KEY` on into it and restart the server. Then load the sample events again as above: that also stores the hash of the key.
- Every 10 minutes the online site tries failed emails again. Locally you start that yourself by opening http://localhost:5173/cdn-cgi/handler/scheduled.

## Collected events

Online, the events come from official sources. A job on GitHub collects them every day; it never runs on your computer. [The guide](docs/deployment.md#collecting-events) explains how to start and stop it, and [docs/sources/](docs/sources/) holds what each source allows.

## Check everything

```sh
npm run verify
```

This runs lint, type check, tests and build. It needs neither the database nor a `.env` file. Without `.env`, the build warns about missing secrets; that is expected.

The tables and access rules have their own tests, which need the local database:

```sh
npm run db:start
npx supabase migration up   # if the database was already there
npm run verify:db
```

They add and remove their own records and leave the rest of your local data alone.

What only happens in a browser, such as loading more events while scrolling, is tested in Chromium at phone size. This needs neither the database nor a `.env` file:

```sh
npx playwright install chromium   # once, and again after a Playwright update
npm run verify:browser
```

To run all of `npm test` or all browser tests faster, use several copies of the project side by side. The first run installs their packages in the system's folder for temporary files, which takes a minute or two:

```sh
npm run parallel -- test
npm run parallel -- browser
```

Some things are only in the built site, such as how long browsers may keep its files. This builds the site and checks it, also without the database and `.env`:

```sh
npm run verify:built
```

## Put it online

Merging to `main` does it: the pipeline runs all checks again, then updates the online database and publishes the site. No npm command deploys from your computer. [The guide](docs/deployment.md) explains the setup and what to do when a deployment fails.

## Where things are

| Path | What it holds |
|---|---|
| `app/routes/` | Pages and endpoints |
| `app/components/` | Parts of a page |
| `app/domain/` | Types and rules that need no database, shared by server and browser |
| `app/texts/` | Interface text, kept apart from code |
| `app/lib/` | Shared code; files ending in `.server.ts` stay on the server |
| `workers/app.ts` | Entry point on Cloudflare Workers |
| `supabase/migrations/` | Database changes; never edit one that has been applied |
| `supabase/seed.sql` | Made-up events and the hash of the local site key, for the local database only |
| `collector/` | The job that collects events from official sources |
| `public/` | Files served as they are, and `_headers` with the rules for the built files |
| `scripts/` | Deployment, the check of a built site, the local inbox for emails, and helpers behind npm commands |
| `tests/` | Automated tests |
