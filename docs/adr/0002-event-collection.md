# ADR 0002: How events are collected

- **Status:** Accepted
- **Date:** 2026-12-23
- **Deciders:** the owner, with the plan of `collect-first-source`

Limits and versions were checked on 2026-12-23. This replaces the "Event collection" row of ADR 0001.

## Context

Real events come from official sources, starting with the Sofia Puppet Theatre. A collection reads about 30 pages a day, five seconds apart. The owner must hear about a failure, and our own email doesn't exist yet. ADR 0001 planned a separate Cloudflare Worker, started on a schedule. The roadmap also asks whether collection uses AI.

## Decision

1. **A scheduled GitHub job collects events**, as a script in `collector/`. Cloudflare's free plan allows 10 ms of computing and 50 requests per run, which is too tight, and a Worker would need its own deployment and its own way to report failures. GitHub emails about failed scheduled runs.
2. **No AI.** Fixed rules read the pages. They are regular, the result can be tested, nothing can be invented, and nobody's text is sent to an AI service.
3. **`node-html-parser` reads the HTML**, as a development dependency: the site never uses it. Patterns over raw HTML would break on harmless changes. `parse5` can't search by class, and `cheerio` brings many more packages.

Considered: the Worker on Cloudflare's paid plan, for $5 a month. It remains the way back if GitHub's servers are refused by a source or its schedule proves too unreliable.

## Consequences

- One pipeline, no second deployment, and no extra cost.
- GitHub can delay or drop a scheduled run, and a dropped one sends no email. `keep-events-current` has to notice events that weren't checked for too long.
- Each source needs its own page reader, tested against saved pages, and a record in `docs/sources/`.
- A source in free text, such as the city library, can't be read this way. Using AI for it needs a new ADR with the service, a cost limit and data rules, and the source's permission for that use.
- The job's database key can only store collections. It could also manage login accounts, so this must be reviewed before `organiser-accounts`. Reviewed in ADR 0004.
