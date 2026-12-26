# Design

## Context

`workers/app.ts` already sets headers on every answer of the Worker, and `public/_headers` on the built files, which Cloudflare serves without the Worker. See proposal.md for the reason.

## Goals / Non-Goals

**Goals:** both headers on every answer, in the two places that set the others.

**Non-Goals:** a policy for scripts; a check of these headers after each deployment.

## Decisions

- **`frame-ancestors 'none'`, not `X-Frame-Options`:** decided by the owner. Every current browser knows it. The site shows none of its own pages in a frame, so `'self'` isn't needed.
- **Set, not added, in the Worker:** no page sets a policy of its own today. A later policy for scripts belongs in the same place.
- **The redirect to HTTPS gets them too:** "every answer" then has no exception to remember.

## Risks / Trade-offs

- [A route later sets its own `Content-Security-Policy`, which the Worker replaces] → the Worker is the one place for it, and a comment says so.
- [The local inbox stops showing emails] → it isn't served by the Worker; its existing tests are run.

## Personal data

None is stored or shown.

## Rollback plan

Revert the commit and deploy. Browsers don't remember either header.

## Decisions made while building

- **The deployment's check of the live site doesn't look for these headers.** The tests of the built site do. If Cloudflare ever dropped them, nobody would be told.
- **The redirect to HTTPS is tested on the built site,** because only there a test can already ask without encryption.
