# Proposal

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Roadmap slice:** none; a finding of the code review
- **Risk tier:** 3, because it changes security headers of every answer

## Why

Another site can show ours inside a frame of its own and lead a signed-in organiser or the admin to press a button without knowing it. A browser may also guess that a file is something else than we say. Two headers prevent both.

## What Changes

- Every answer of the site, from the Worker and for the built files, sends `X-Content-Type-Options: nosniff` and `Content-Security-Policy: frame-ancestors 'none'`.
- Not included: a policy that says which scripts may run. It is a possible later step, and needs a value for each answer because the pages have inline scripts.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `site-publishing`: one new requirement, "Other sites can't show the site in a frame".

## Impact

- `workers/app.ts`, `public/_headers`, and the tests of both.
- No other site is known to show ours in a frame; one that does would stop working. Links from other sites work as before.
- The local inbox (`scripts/local-inbox.ts`) shows emails in a frame. It is served by the development server, not the Worker, and has a policy of its own, so it isn't affected.
- No API, stored data or personal data changes.

## Manual checks before merge

None.
