# Architecture: kids-events

Describes what exists today, the project skeleton. Planned parts are marked as planned; the choices behind them are in `docs/adr/0001-tech-stack.md`. Keep this file current: outdated architecture docs are worse than none.

## Context

```
browser ──► kids-events (Cloudflare Worker) ──► Supabase (Postgres)
```

Planned: a separate Worker, started on a schedule, that collects events from official sources, and Resend for email.

## Main flows

### Flow 1: show a page
1. `workers/app.ts` receives the request and passes it to React Router.
2. The matching route in `app/routes/` renders on the server, with texts from `app/texts/bg.ts`.

### Flow 2: health check
1. `GET /health` calls the database function `health_check()` through `app/lib/supabase.server.ts`.
2. It answers 200 if the database replied within 3 seconds, otherwise 503. A failure is logged with its cause and a request ID.

## Components

| Path | Responsibility |
|---|---|
| `workers/app.ts` | Entry point on Cloudflare Workers |
| `app/root.tsx` | Page shell and error page |
| `app/routes.ts`, `app/routes/` | Addresses, pages and endpoints |
| `app/lib/supabase.server.ts` | Database client with an anonymous visitor's rights; server only |
| `app/texts/` | Interface text, kept apart from code |
| `supabase/migrations/` | Database changes |

## Data

| Store | What it holds | Owner |
|---|---|---|
| Supabase Postgres | `events`: one row per event. `event_performances`: its dated starts and ends, deleted with the event. The `health_check()` function | this repo |

Visitors and signed-in users can only read, and only published events and their performances: rights and row-level rules both enforce it. A new event is unpublished. Only the database administrator can write.

## Integrations

| System | Protocol | Contract file |
|---|---|---|
| Supabase | HTTPS through `supabase-js` | `supabase/migrations/` |

## Deployment

- Runtime: Cloudflare Workers, configured in `wrangler.jsonc`
- Environments: local only so far; the first deployment is the `private-preview` slice in the roadmap
- Config and secrets: `.env` locally, Cloudflare secrets when deployed
