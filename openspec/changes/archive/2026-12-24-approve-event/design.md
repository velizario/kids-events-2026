# Design

## Context

- The site calls the database as an anonymous visitor and has no privileged key (`createSupabaseClient()`). Anyone who knows the public key can call what the site can.
- `submit_event()` and `store_collection()` are the pattern for guarded writes: one `security definer` function with rights for one role.
- An event waits as `events.is_published = false` with a row in `event_submissions`, which nobody can read through the public interface.
- Nothing in the site runs on a schedule. Collection runs on GitHub.
- Checked 2026-12-24: Resend drops a repeat with the same `Idempotency-Key` for 24 hours, keeps emails 30 days, and allows 100 emails a day and 10 requests a second on the free plan. Its testing domain delivers only to the account's own address. Cloudflare's free plan allows 5 scheduled triggers an account. `waitUntil()` runs at most 30 seconds after the answer.

## Goals / Non-Goals

**Goals:** the right to decide lives in one secret with a narrow reach; an email is never lost silently; no new dependency; everything can be tried locally without an account.

**Non-Goals:** a general job queue, email templates with a library, an admin area.

## Decisions

All are proposed: the owner left them to Claude.

### 1. The site proves itself with a key of its own
`SITE_KEY` is a random secret that only the Worker has. The database keeps its SHA-256 in a private table `site_keys`. New functions take the key as their first argument, compare the hash and raise `42501` if it is wrong:

| Function | Does |
|---|---|
| `submission_for_review(site_key, wanted_id)` | the event with its performances, the sender's email and the decision |
| `decide_submission(site_key, wanted_id, verdict, reason)` | `decided`, `already_approved`, `already_refused`, `over` or `not_found` |
| `take_due_emails(site_key)` | claims emails that are due and returns what each needs |
| `record_email_result(site_key, email_id, was_sent, problem)` | marks as sent, or plans the next try |

They are `security definer`, granted to `anon` only, and touch only events with a row in `event_submissions`. The administrator can call `decide_submission_as_admin(wanted_id, verdict, reason)`, which has no key and no grants; the guide uses it instead of the bare `update`.

*Alternatives:* Supabase's secret key in the Worker reaches login accounts and collections too. Emails from inside the database (`pg_net`) need the Resend key there and put templates into SQL. Accounts for the admin come with slice 10, and wouldn't help from an email.

### 2. The link holds a code made from the key
`/review-event/<id>?code=<HMAC-SHA-256 of the event's ID with SITE_KEY>`. The Worker checks it in constant time before asking the database. Nothing about links is stored. A link works while the event waits in the database; replacing the key ends all of them.

Logs drop the query, `Referrer-Policy: strict-origin` keeps the code out of the `Referer` of the page's own requests, whose headers logs can hold, links to other sites are `noreferrer`, and answers are `no-store`. Whoever gets the forwarded email can decide on that one event: accepted, as for any approval by email.

The code is shown to the admin only, never in an answer to a visitor.

### 3. One link, then buttons
GET shows, POST decides. The page builds on `EventDetailsView` with `isPreview`, like `SubmissionPreview`. Refusing has a text field for the reason beside its own button. After a decision a 303 leads back to the same address, which shows the result, so reloading sends nothing.

*Alternative:* two links that decide at once. Mail scanners would publish events.

### 4. Emails wait in the database
Table `event_emails`: `id`, `event_id` (cascade, references `event_submissions`), `kind` (`review`, `approved`, `refused`; unique with `event_id`), `created_at`, `attempts`, `next_attempt_at`, `sent_at`, `last_problem` (a short code only). No address or text is in it.

- `submit_event()` adds `review` in the same step as the event. `decide_submission()` adds the result. The migration adds `review` for events that already wait.
- `take_due_emails()` claims up to 10 with `for update skip locked`, counts the attempt and plans the next one after 5 minutes, 15 minutes, 1, 4, 12 and then every 24 hours. So a run that dies loses nothing.
- A `review` email of an event that is already decided or over is dropped.
- The email's `id` is the `Idempotency-Key`. A repeat within 24 hours has the same content, because a sent event and a decision don't change.
- Delivery is at least once: after 24 hours a double is possible if Resend accepted an email and the answer got lost each time.

Sending starts right after an event or a decision with `waitUntil()`, and every 10 minutes from a scheduled run of the Worker (`triggers.crons`), which costs one of five free triggers.

### 5. Resend through `fetch`
One POST with JSON, a 10-second limit and four headers. ADR 0001 names the `resend` package; ADR 0003 replaces that line. The address of the service is a setting, `EMAIL_API_URL`, so tests and development use their own.

Texts are in `app/texts/emails-bg.ts`, as plain text and simple HTML with everything escaped. Subjects are one line.

### 6. Settings
`SITE_KEY`, `SITE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_EMAIL`, and `EMAIL_API_URL` with Resend's as the default. `app/lib/email-settings.server.ts` gives all or null. The deployment takes `SITE_KEY`, `RESEND_API_KEY`, `EMAIL_FROM` and `ADMIN_EMAIL` from GitHub's secrets, `SITE_URL` from `PREVIEW_URL`, and stores the key's hash with `supabase db query` after the migrations and before publishing.

### 7. A second pair of eyes on GitHub
`waiting_too_long()` returns, for the role of the collection key only, how many emails and how many undecided events have waited over 6 hours, and whether the site's key is stored. The new workflow `Daily checks` runs `scripts/daily-checks.ts`, which fails on stuck emails, or on undecided events when the site has no email settings. GitHub then emails the owner. It is apart from `collect.yml`, so stopping the collection doesn't stop it.

### 8. Local inbox
In development, a Vite plugin (`scripts/local-inbox.ts`, `apply: "serve"`) takes Resend's request at `/__inbox/emails` and shows the emails at `/__inbox`. They are in memory only. `.env.example` points there and holds a made-up local key; `supabase/seed.sql` stores its hash. The plugin isn't in a build, and a test of the built site checks that.

### Personal data

| Data | Why | Who sees it | Until |
|---|---|---|---|
| Sender's email in Resend | delivering the result | the owner, in Resend | 30 days after sending |
| Event's details in the admin's email | deciding | the owner, in Gmail, and Resend | by hand with the other emails; Resend 30 days |
| Decision, its time and the reason | the page and the email | the owner; the sender gets the reason | deleted with the sender's email |

## Risks / Trade-offs

- [`SITE_KEY` leaks] → It can read senders of waiting events and decide on them, nothing else. The guide says how to replace it.
- [Spam fills the admin's inbox and Resend's 100 a day] → 20 events an hour; the rest waits and is sent later. Turnstile is looked at again before `public-launch`.
- [The result goes to a wrong address that the sender typed] → It holds only the event's title and the reason, and leaves only after the admin's decision.
- [Scheduled run has 10 ms of processor time on the free plan] → Ten emails at most a run, no libraries; waiting for the network doesn't count.
- [Admin refuses by mistake] → The guide's SQL can publish it; the sender has then already got the refusal.

## Migration Plan

1. Migrations first: additive, the online version ignores them. Its `submit_event()` calls start to store `review` emails, which wait.
2. The site follows. Without settings it behaves as before.
3. The owner adds the settings when ready; waiting events are then emailed.

**Existing data:** waiting events get a `review` email row. Nothing else changes.

**Rollback:** the previous site works with the new database. Removing the four settings and deploying stops emails; to stop deciding, delete the row in `site_keys`.

## Decisions made while building

| Decision | Why | What it costs if wrong |
|---|---|---|
| Triggers on `event_submissions` add the emails, instead of `submit_event()` and `decide_submission()` themselves. | `submit_event()` stays as it is, and a decision made by the administrator in Supabase sends the result too. | One migration. |
| `waiting_too_long()` also returns whether the site's key is stored. | The daily check has to know whether the site has its email settings, and a deployment stores or deletes the key together with them. | One migration. |
| An email that can't be written gets the problem code `not_written`, and the run goes on. | One broken event must not hold back the others. | None. |
| The confirmation page has a `clientLoader`: without an answer about the email settings it leaves out the promise of an email. | A connection lost after sending would otherwise show an error page, although the event was received. | A few lines. |
| `vite.config.ts` names the email settings for the development server only. | Otherwise `.env` can't switch emails on locally, and requiring them would break the site without email. | None online: a build doesn't contain them. |
| Without scripts, a reason larger than 64 kB is refused but not given back in its field. | The request is refused before it is read in full. It takes about 10,900 letters, and nothing is decided. | The admin types the reason again. |
| While the site's key isn't stored, the daily check counts only undecided events; with it, only stuck emails. Whether an email was ever sent doesn't matter. | On a site without email, a check that is red for weeks would be ignored. With wrong settings from the start, stuck emails still turn it red, and after the settings are removed, undecided events count again. | If the key's row is deleted by hand, stuck emails don't show until the next deployment. |
| Without email settings, the deployment publishes the word `off` for each of them. | Wrangler keeps secrets that aren't named, and whether Cloudflare accepts empty ones is unproven. | One line. |
| `tests/deploy.test.ts` now expects three steps with secrets, not two. | The new workflow `Daily checks` needs the collection key. `proposal.md` didn't name this assertion. | None. |
| After a changed `SITE_KEY` and a failed publishing, the old site can't send or decide until a deployment works. | The key's hash is stored before the site changes. | A short pause in approvals; events are still received. |
| The page also tells when an approved event isn't public any more. | The administrator can hide an event by hand, and the page linked to a page that doesn't open. | One more field in a database function. |
| The form refuses email addresses that Resend can't deliver to, such as `a,b@x.bg` or one with two dots in a row, by the same rule as the settings (`app/domain/email-address.ts`). | The result would stay stuck, and the sender wouldn't learn of the typo. | A person with a very unusual address can't use it. |
| The form and the settings refuse email addresses with letters outside ASCII, before and after the @, and the form asks for Latin letters. | Cyrillic letters that look Latin are typed by mistake far more often than such mailboxes exist, and the result would stay stuck. | A person whose real address has such letters needs another one to send an event. |
| `submit_event()` still accepts some email addresses that the form refuses. | Only someone who calls the database directly gets past the form. | One stuck email for each, which the daily check reports and the owner removes by hand. |
| Emails in the admin's Gmail are deleted by hand, following a monthly routine in `docs/deployment.md`. | The site has no access to the mailbox. | If the owner skips it, the privacy notice's 31 days aren't kept. |
