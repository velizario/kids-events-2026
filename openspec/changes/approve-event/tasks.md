# Tasks

Scenario names refer to `specs/event-approval/spec.md` (EA), and `event-submission` (ES), `event-records` (ER), `privacy-notice` (PN) and `site-publishing` (SP) beside it. Decisions refer to `design.md`. Test data is made up, at `example.test`. Every commit message ends with the usual co-author line.

## 1. Database

### Task 1.1: Decide on a sent event

- [x] 1.1 Decide on a sent event (decision 1). Failing tests first, in a new `tests/db/decide-submission.test.ts` that removes its own records: EA "Published", "Refused", "Pressed twice" in both orders and in parallel, "Event is over", "Past the page" for each function and role with a missing and a wrong key, "Deleted event"; a reason over 500 characters is refused without repeating it; ER "Site's key goes beyond its task"; the daily deletion still removes everything; the administrator's variant can't be called through the public interface. Then add the migration, apply it with `npx supabase migration up`, run `npm run db:types`. Update the data section of `docs/architecture.md`. Verify: `npm run verify:db` and `npm run typecheck` pass. Commit: `NOKEY: Decide on sent events with the site's key`

### Task 1.2: Keep emails until they are sent

- [ ] 1.2 Keep emails until they are sent (decisions 4 and 7). Failing tests first, in a new `tests/db/event-emails.test.ts`: EA "Sent twice" (one row), "Two runs at once", "Sender's email already deleted", the pauses between tries, at most 10 a call, a sent email isn't taken again, a `review` email of a decided or past event is dropped, one result email for a decision, `waiting_too_long()` just before and after 6 hours, and "Someone else asks". Events that wait when the migration runs get an email. Then add the migration, apply it, update the types and `docs/architecture.md`. Verify: `npm run verify:db` and `npm run typecheck` pass. Commit: `NOKEY: Store emails until they are accepted`

## 2. Sending emails

### Task 2.1: Write the emails

- [ ] 2.1 Write the emails (decisions 2, 5 and 6). Failing unit tests first, in new `tests/emails.test.ts` and `tests/email-settings.test.ts`: the content of EA "New event", "Page code in a text", "Published", "Refused without a reason" and with one; no sender's address in the admin's email; unknown details named as not stated; settings that are complete, missing or partly there; the code of a link is stable, differs for each event and key, and a wrong one of any length is refused. Then add `app/texts/emails-bg.ts`, `app/lib/email-settings.server.ts` and the code for links. Add ADR 0003 and point to it from ADR 0001. Verify: `npm test -- tests/emails.test.ts tests/email-settings.test.ts` and `npm run typecheck` pass. Commit: `NOKEY: Write the emails about sent events`

### Task 2.2: Send what is waiting

- [ ] 2.2 Send what is waiting (decisions 4 to 6). Failing tests first, in a new `tests/send-emails.test.ts` with a stand-in email service beside `tests/stand-in-database.ts`: after a visitor sends an event the email arrives; EA "Email service is down", "Service comes back", "Limit of the service", "Log entry", "No settings" and "Settings are added"; the same `Idempotency-Key` for each try; the scheduled run sends too. ES "Result by email". Then add the sender, call it after `submit_event` and from `scheduled` in `workers/app.ts`, and add the trigger to `wrangler.jsonc`. Update `docs/architecture.md`. Verify: `npm test` passes. Commit: `NOKEY: Email the admin about sent events`

### Task 2.3: See emails locally

- [ ] 2.3 See emails locally (decision 8). Failing tests first, in a new `tests/local-inbox.test.ts`: a posted email is listed and can be opened, its HTML can't run scripts in the inbox, a wrong key is refused as by Resend; in `tests/built/built-site.test.ts`: the built site has no inbox. Then add the plugin, the settings in `.env.example` and the hash in `supabase/seed.sql`. Update `README.md` and `AGENTS.md`. Verify: `npm test` and `npm run verify:built` pass. Commit: `NOKEY: Show emails in a local inbox`

## 3. Deciding

### Task 3.1: Decide on a page

- [ ] 3.1 Decide on a page (decisions 2 and 3). Failing tests first. In a new `tests/review-event.test.ts`: EA "Link from the email", "Someone without the link" with no call to the database, "Deleted event", "Mail program opens the link", "Published", "Refused", "Reason too long", "Pressed twice", "Event is over", "Database can't be reached", answers that aren't kept, and the sender's email about the result. In a new `tests/browser/review-event.spec.ts`: publishing and refusing with a keyboard and without scripts, "Leaving halfway", Back after a decision, and 320 pixels. Add the address to `tests/routes.test.ts`. Update `docs/architecture.md`. Verify: `npm test` and `npm run verify:browser` pass. Commit: `NOKEY: Publish or refuse a sent event from the email`

### Task 3.2: Say it in the privacy notice

- [ ] 3.2 Say it in the privacy notice. Failing tests first, in `tests/privacy.test.ts`: PN "Sender reads the notice" and "Who delivers the emails". Change the text and its date. Verify: `npm test -- tests/privacy.test.ts` passes. Commit: `NOKEY: Explain the emails in the privacy notice`

## 4. Online

### Task 4.1: Publish the email settings

- [ ] 4.1 Publish the email settings (decision 6). Failing tests first, in `tests/deploy.test.ts`: SP "No email settings", "Some are missing", "All are there" and "Site's key was changed"; invalid values are refused without repeating them; the key's hash is stored after the migrations and before publishing, and a failure there stops the deployment; the log shows no value. Then change `scripts/` and `.github/workflows/deploy.yml`. In `docs/deployment.md`: setting up Resend and the four values, deciding by email, deciding in Supabase, replacing the key. Verify: `npm test -- tests/deploy.test.ts` passes. Commit: `NOKEY: Deploy the email settings`

### Task 4.2: Check daily for stuck emails

- [ ] 4.2 Check daily for stuck emails (decision 7). Failing tests first, in a new `tests/daily-checks.test.ts`: EA "Stuck email", "All sent", undecided events on a site that never sent an email, a database that can't be reached fails the check, and no key in the output. Then add `scripts/daily-checks.ts` and `.github/workflows/daily-checks.yml`. Update `docs/architecture.md` and `docs/deployment.md`. Verify: `npm test -- tests/daily-checks.test.ts` passes. Commit: `NOKEY: Tell the owner when emails are stuck`

## 5. Final check

### Task 5.1: Check the whole change

- [ ] 5.1 Check the whole change. Verify: `npm run verify`, `npm run verify:db`, `npm run verify:browser`, `npm run verify:built` and `openspec validate --all --strict` pass. In the running site with the local database, at phone size: send an event, open the email in the local inbox, publish it, see it in the list and see the sender's email; then refuse another one with a reason. Fix what fails, and commit only if something changed: `NOKEY: Fix findings from the final check`

## Workflow follow-up

- Run `/aidd:review-pr`, fix its findings and archive the change on this branch. Pushing and the pull request wait for the owner.
