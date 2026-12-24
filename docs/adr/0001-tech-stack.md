# ADR 0001: Tech stack

Status: accepted 2026-12-22

Versions, prices and limits were checked on 2026-12-21 and 2026-12-22.

## Context

The product is a public events site for parents in Sofia, with organiser submissions and automatic collection of events (see `docs/product/brief.md`). What matters for the choice:

1. Parents find events through search engines, so pages must be rendered on the server.
2. At most €50 a month before there is revenue.
3. Little upkeep for one owner.
4. Development works on Windows.
5. Personal data is kept in the EU where possible.
6. The owner knows React, TypeScript and the JavaScript ecosystem, and already has a Cloudflare account.

## Decision

One repository, TypeScript throughout.

| Part | Choice | Version |
|---|---|---|
| Runtime for tooling | Node.js 24 LTS | 24.x, supported until 2028-04-30 |
| Language | TypeScript | 6.0.3 |
| App framework | React with React Router (framework mode, server rendering) | React 19.3.1, React Router 8.5.5 |
| Build tool | Vite with the Cloudflare plugin | Vite 8.4.5, plugin 1.72.3 |
| Styling | Tailwind CSS | 4.3.5 |
| Hosting | Cloudflare Workers, deployed with Wrangler | Wrangler 4.176.2 |
| Database, organiser login (see ADR 0004), pictures | Supabase, Frankfurt region | supabase-js 2.121.0, CLI 3.7.0 |
| Event collection | A scheduled GitHub job; see ADR 0002. First planned: a separate Worker started by a Cloudflare Cron Trigger | – |
| Email | Resend, Ireland sending region, called without its package; see ADR 0003 | – |
| Tests | Vitest and Playwright | 5.1.2 and 1.66.1 |
| Lint | ESLint with typescript-eslint | 10.17.0 and 8.77.0 |

The lockfile is the source of truth for exact versions once the skeleton exists.

**TypeScript 6.0 rather than 7.1:** typescript-eslint 8.77.0 accepts only versions below 6.1. Upgrade when it supports 7.

**Cloudflare plugin 1.x rather than 2.x:** version 2 came out on 2026-12-08 and no longer reads `wrangler.jsonc`. Cloudflare's own starter still uses 1.x, which is still updated. Move to 2.x when the starter does.

**Expected monthly cost**, without the domain:

| Service | While building | Once public |
|---|---|---|
| Cloudflare Workers, paid plan | $5 | $5 |
| Supabase | $0 | from $25, for daily backups |
| Resend | $0 | $0 up to 3,000 emails a month and 100 a day |
| **Total** | **$5** | **about $30** |

## Options considered

- **A. React Router and Vite on Cloudflare Workers (chosen).** Directly supported by Cloudflare and the fewest moving parts. It has fewer examples and ready-made parts than Next.js.
- **B. Next.js on Cloudflare Workers.** Larger ecosystem, but it needs the OpenNext adapter, which does not guarantee Windows support.
- **C. Next.js on Vercel.** The smoothest home for Next.js, but about $45 a month once public and one more provider.
- **AWS** was the owner's first thought. Left out because it needs more setup and upkeep than this product justifies.

## Consequences

- Workers is not a full Node.js server, so each library must be checked for Workers support before it is added.
- Supabase's row-level access rules decide who can read or change each record. They are a high-risk area and need automated tests.
- The Supabase region cannot be changed later without moving to a new project.
- **Resend stores account data, email metadata and logs in the United States, whichever sending region is used.** Organisers' email addresses are affected. Before the first email to a real organiser, check the data processing agreement and the transfer rules, and name Resend in the privacy notice.
- Resend needs a verified domain, so the product name and domain must be settled before organiser submissions go live.
- Supabase's built-in email is not meant for production. Login emails go through Resend too.
- Running Supabase locally needs Docker.
- Collection scripts must respect each source's robots.txt and terms. Whether AI may be used on a source's text is part of that check.
