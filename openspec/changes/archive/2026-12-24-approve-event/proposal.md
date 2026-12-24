# Proposal: approve-event

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 3. It publishes events, sends personal data to a new processor, adds a secret and changes the database and the deployment.
- **Roadmap slice:** 7, `approve-event`
- **Agreement:** on 2026-12-24 the owner approved building slices 7 to 13 without being asked, with every design choice and plan approval left to Claude. All choices in this change are therefore **proposed** until the owner has read them.

## Why

Events that people send wait unseen in the database until the owner looks there and pastes SQL. The owner should learn about each one by email, decide with a tap on the phone, and the sender should hear the result.

## What Changes

- **Email to the admin** for each sent event, with its details and one link.
- **A page behind that link** shows the event as parents would see it, with the sender's email and two choices: publish, or refuse with an optional reason. Opening the link changes nothing, because mail programs open links by themselves.
- **Email to the sender** with the result, with a link to the event or the reason.
- **Emails aren't lost.** They wait in the database and are tried again until they are accepted. If one is stuck, a daily check on GitHub fails, and GitHub emails the owner.
- **The site works without email set up.** Then it behaves as today: events wait, and the owner decides in Supabase.
- **Local inbox:** in development, emails go to a page on the developer's machine and never leave it.
- The confirmation page and the privacy notice say that the result comes by email. The notice names Resend.

### Not in this change

- An email that only confirms receipt. Anyone can type any address, so it could be used to bother strangers.
- Changing a decision on the page. Hiding a published event comes with `admin-controls`; until then the guide's SQL does it.
- Accounts, and a list of waiting events (`organiser-accounts`, `admin-controls`).

## Capabilities

### New Capabilities

- `event-approval`: how the admin learns about sent events and decides on them, how the sender hears the result, and what happens when an email can't be sent.

### Modified Capabilities

- `event-submission`: the confirmation may promise the result by email, and the site's own approval can read who sent an event.
- `event-records`: the approval can publish a sent event.
- `privacy-notice`: emails about the result, and who delivers them.
- `site-publishing`: optional email settings, checked and published by the deployment.

## Impact

- **Code:** a route, server code for approval and email, a scheduled run in `workers/app.ts`, texts, the deployment script, one new workflow.
- **Addresses:** new is `/review-event/:eventId`.
- **Database contract:** additive. New columns on `event_submissions`, two private tables and new functions. `submit_event()` keeps its input and answers. The version that is online keeps working.
- **Dependencies:** none. Resend is called with `fetch`; `docs/adr/0003-email-and-site-key.md` says why and changes that line of ADR 0001.
- **Baseline:** not needed; all touched areas have living specs.
- **Existing tests that must change:** `tests/routes.test.ts` (new address), tests of the confirmation's and the notice's text, `tests/deploy.test.ts` where it lists the published secrets or the commands, and `tests/submission.test.ts` where it accepts the email `иван@пример.тест`, which is now refused.
- **Documents:** `docs/architecture.md`, `docs/deployment.md`, `docs/adr/`, `AGENTS.md`, `.env.example`.
- **Other repos:** none.

## Open questions

None that block building. For the owner, before emails go to real senders:

1. Product name and domain. The working name stays `Детски събития в София`, in `app/texts/bg.ts`.
2. Resend account and verified domain. Until then Resend delivers only to the account's own address, so the email to the admin can work first.

## Manual checks before merge

- Legal check of the changed privacy notice, and Resend's data processing agreement: Resend stores emails in the United States for 30 days.

## Manual checks after merge

- With the settings in place: send an event, get the email, publish it from the phone, and get the result at a second address.
- See that the workflow `Daily checks` has run.
