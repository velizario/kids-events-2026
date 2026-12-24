# Proposal: organiser-accounts

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 3. It adds sign-in, personal data, database functions and a deletion job.
- **Roadmap slice:** 10, `organiser-accounts`
- **Agreement:** on 2026-12-24 the owner approved building slices 7 to 13 without being asked, with every design choice and plan approval left to Claude. All choices here are **proposed** until the owner has read them.
- **Stacked on:** `add-more-sources`, which isn't merged yet.

## Why

An organiser who sends events often has to remember what they sent and wait for an email to learn what became of it. With an account they see all their events and the state of each, and don't type their address again.

## What Changes

- **Signing in with a code by email.** An organiser types their email address and gets a code of 8 digits. There is no password. A first sign-in makes the account, so signing up, confirming the address and logging in are one step.
- **My events:** the events sent from this address, with their state: waiting, published, refused with the reason, or over. Events that were sent before the account existed are there too.
- **Sending while signed in:** the form uses the account's address and doesn't ask for it. The form without an account stays as it is.
- **Signing out, and deleting the account.** Deleting removes the address everywhere on the site, and the events that aren't published.
- **Unused accounts are deleted** after 24 months, and those never confirmed after a day.
- **A setting switches accounts on.** Without it the site has no sign-in and works as before, because online the owner has to set up the emails with codes first.
- **The privacy notice** describes the account and its necessary cookie.

### Not in this change

- Changing or cancelling an event (`manage-own-events`), and blocking an organiser (`admin-controls`).
- Passwords, sign-in with Google or Facebook, several people in one account, changing the address of an account.
- Accounts for parents: the brief excludes them.

## Capabilities

### New Capabilities

- `organiser-accounts`: signing in and out, my events, deleting an account, and how long accounts are kept.

### Modified Capabilities

- `event-submission`: a sender with an account can see their own events, and nobody else's.
- `privacy-notice`: accounts and the necessary cookie.

## Impact

- **Code:** three pages, the session cookie, the form for sending, the home page's links.
- **Database contract:** new functions `my_events()` and `delete_my_account()` for signed-in users, and a daily job `delete-old-accounts`. Nothing existing changes, so the version that is online keeps working.
- **Dependencies:** none. `@supabase/supabase-js` already has sign-in.
- **Deployment:** one optional setting, `ORGANISER_ACCOUNTS`.
- **Local development:** the local database also runs a mailbox for the codes, at http://localhost:54324.
- **Baseline:** not needed; all touched areas have living specs.
- **Existing tests that must change:** the list of the site's addresses; the helper for signed-in test users, because new addresses have to be confirmed as online.
- **Documents:** ADR 0004, `docs/architecture.md`, `docs/deployment.md`, `AGENTS.md`.
- **Other repos:** none.

## Open questions

None that block building.

## Manual checks before merge

None.

## Manual checks after merge

- The site works as before while `ORGANISER_ACCOUNTS` isn't set.
- After the owner has set up the emails at Supabase and the setting: sign in with an address that isn't the owner's, and with one that already has an account.
