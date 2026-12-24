# Tasks

Scenario names refer to `specs/organiser-accounts/spec.md` (OA), `event-submission` (ES) and `privacy-notice` (PN) beside it. Decisions refer to `design.md`. Test data is made up. Every commit message ends with the usual co-author line.

## 1. Database

### Task 1.1: Let organisers read and delete what is theirs

- [x] 1.1 Let organisers read and delete what is theirs (decisions 1, 2, 4, 6, 7, 8). Local settings first: codes of 8 digits for 15 minutes, confirmed addresses as online, the local mailbox, the Bulgarian templates in `supabase/templates/`; the helper for test users adapts, and one test signs in with the code from the mailbox. Failing tests in `tests/db/organiser-accounts.test.ts`: OA "States", "Capitals", "Another organiser", "Visitor", "Foreign address with a password", "Deleting", "Someone else", "Long unused", "Never confirmed"; ES "Organiser with an account". Then the migration and types. Verify: `npm run verify:db` and `npm run typecheck` pass. Commit: `NOKEY: Let organisers read and delete what is theirs`

## 2. Site

### Task 2.1: Sign in and out

- [x] 2.1 Sign in and out (decisions 1, 3, 9). The stand-in database learns to sign in. Failing tests in `tests/sign-in.test.ts`: all OA scenarios of signing in, too many tries, the session and the setting; renewing the token; nothing personal in the log. Then the session, the page, signing out and the texts. Also from earlier notes: at most 64 characters before the @, and the decision page's stricter `Referrer-Policy` for an address written with codes such as `%72`. Verify: `npm test` passes. Commit: `NOKEY: Sign in with a code by email`

### Task 2.2: Show my events

- [x] 2.2 Show my events (decisions 4, 6). Failing tests in `tests/my-events.test.ts`: OA "States", "Nothing sent yet", "Visitor", "Signing out"; page code in a title or reason; the database that can't be reached. Then the page. Verify: `npm test` passes. Commit: `NOKEY: Show organisers their events`

### Task 2.3: Send while signed in

- [x] 2.3 Send while signed in (decision 5). Failing tests: OA "Sending while signed in" with all three scenarios; the links on the home page, the form and the confirmation, with and without the setting. Then the form. Verify: `npm test` passes. Commit: `NOKEY: Send events from an account`

### Task 2.4: Delete the account

- [x] 2.4 Delete the account (decision 7). Failing tests: OA "Deleting" and "Another site" for the page. Then the page. Browser tests in `tests/browser/organiser-account.spec.ts` for the whole way at phone size, with and without scripts, the focus after each step, and 320 pixels. Verify: `npm test` and `npm run verify:browser` pass. Commit: `NOKEY: Let organisers delete their account`

## 3. Putting it online

### Task 3.1: Prepare the setting, the notice and the guide

- [x] 3.1 Prepare the setting, the notice and the guide (decisions 9, 10; PN). Failing tests: the setting in `tests/deploy.test.ts`, the notice in `tests/privacy.test.ts`. Then `scripts/deployment-settings.ts`, `deploy.yml`, the notice, ADR 0004, `docs/architecture.md`, `docs/deployment.md` (setting up the emails at Supabase, switching on and off, deleting somebody's account on request), `AGENTS.md`. Verify: `npm run verify` passes. Commit: `NOKEY: Prepare accounts for going online`

## 4. Final check

### Task 4.1: Check the whole change

- [x] 4.1 Check the whole change. Verify: `npm run verify`, `npm run verify:db`, `npm run verify:browser`, `npm run verify:built` and `openspec validate --all --strict` pass. In the running site with the local database at phone size: sign in with the code from the local mailbox, send an event, publish it as admin, see the state change, sign out, sign in again, delete the account. Commit only if something changed: `NOKEY: Fix findings from the final check`

## Workflow follow-up

- Done: `/aidd:review-pr`, fix its findings and archive the change on this branch. Pushing and the pull request wait for the owner.
