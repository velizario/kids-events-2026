# Tasks

Scenario names refer to `specs/admin-controls/spec.md` (AC), `event-submission` (ES), `event-collection` (EC) and `privacy-notice` (PN) beside it. Decisions refer to `design.md`. Test data is made up. Every commit message ends with the usual co-author line.

## 1. Database

- [x] 1.1 Let the admin hide, block and switch (decisions 1 to 5). Failing tests in `tests/db/admin-controls.test.ts`: AC "Asking the database directly", "Another admin address", "Waiting event", all of finding, hiding, blocking and ending a block; ES both; EC both, and the comparison with `collector/sources.ts`. Then the migration, the made-up admin in `supabase/seed.sql`, and the types. Verify: `npm run verify:db` and `npm run typecheck` pass. Commit: `NOKEY: Let the admin hide events and block senders`

## 2. Site

- [x] 2.1 Show the overview (decisions 2, 6). The stand-in database learns the admin's functions. Failing tests in `tests/admin.test.ts`: AC "Admin", "Another organiser", "Visitor with a link", the overview, finding, switching a source, ending a block, "Database can't be reached", "Another site"; nothing personal in the log. Then `/admin`, `?next=` for signing in, and the link in my events. Verify: `npm test` passes. Commit: `NOKEY: Show the admin what needs them`
- [x] 2.2 Hide events and block senders (decisions 3, 4, 6). Failing tests in `tests/admin-event.test.ts`: AC hiding, showing again, blocking with all scenarios. Then `/admin/events/:eventId` and the link on the decision page. Browser tests in `tests/browser/admin.spec.ts` at phone size, with and without scripts, focus and 320 pixels. Verify: `npm test` and the browser tests pass. Commit: `NOKEY: Hide events and block senders on the site`

## 3. Putting it online

- [x] 3.1 Prepare the deployment, the notice and the guide (decisions 1, 5; PN). Failing tests in `tests/deploy.test.ts` and `tests/privacy.test.ts`. Then `scripts/deploy.ts`, the notice, `docs/architecture.md`, `docs/deployment.md`, `AGENTS.md`. Verify: `npm run verify` passes. Commit: `NOKEY: Prepare the admin's pages for going online`

## 4. Final check

- [ ] 4.1 Check the whole change. Verify: `npm run verify`, `npm run verify:db`, `npm run verify:browser`, `npm run verify:built` and `openspec validate --all --strict` pass. In the running site at phone size: sign in as admin, hide and show a collected event, block a sender, send another event from there, end the block. Commit only if something changed: `NOKEY: Fix findings from the final check`

## Workflow follow-up

- Run `/aidd:review-pr`, fix its findings and archive the change on this branch. Pushing and the pull request wait for the owner.
