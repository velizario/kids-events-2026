# Children's events in Sofia

A website where parents in Sofia find events for their children. This is the project skeleton; it has no product features yet.

- [Product brief](docs/product/brief.md)
- [Roadmap](docs/product/roadmap.md)
- [Tech stack decision](docs/adr/0001-tech-stack.md)
- [Principles](constitution.md)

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
- Database screen (Supabase Studio): http://localhost:54323

Stop the database with `npm run db:stop`. Rebuild it from the migrations with `npm run db:reset`; this deletes local data.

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

## Where things are

| Path | What it holds |
|---|---|
| `app/routes/` | Pages and endpoints |
| `app/components/` | Parts of a page |
| `app/texts/` | Interface text, kept apart from code |
| `app/lib/` | Shared code; files ending in `.server.ts` stay on the server |
| `workers/app.ts` | Entry point on Cloudflare Workers |
| `supabase/migrations/` | Database changes; never edit one that has been applied |
| `tests/` | Automated tests |
