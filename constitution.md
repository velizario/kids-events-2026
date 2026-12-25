# Constitution

Status: approved 2026-12-22

Principles that apply to every change in this repository, whoever or whatever writes it. They change rarely and only when the owner agrees. Repo facts and conventions go in `AGENTS.md`.

## 1. Families can rely on what we show
- Never guess a date, time, place, age or price. Say "not stated" or leave the event out.
- Every collected event links to its source and shows when it was last checked.
- Paid placement is always labelled as paid.

## 2. We respect our sources
- A source stays off until its terms and robots.txt are checked and the result is recorded in the repo.
- Use facts and our own words. Use a photo or longer text only with permission.
- Collect slowly, and identify ourselves honestly. Never work around a block or captcha.

## 3. As little personal data as possible
- No data about children. Changing this needs an ADR and a privacy review first.
- Collect a personal detail only when a feature needs it, and define when it is deleted.
- Personal data never appears in logs, tests, sample data or AI prompts.

## 4. Secure by default
- No secrets in code, config files, tests or logs. Use Cloudflare and Supabase secrets, and an ignored `.env` file locally.
- Every table has row-level access rules that deny by default, with tests for who can and can't read or change it.
- Validate all external input at the boundary, including collected pages and organisers' forms.
- Each part gets only the access it needs. Privileged Supabase keys never reach the browser.

## 5. Nothing breaks silently
- Collecting the same source twice has the same effect as once.
- A failed or suspiciously empty collection never deletes events, and it alerts the owner by email.
- Logs are structured and carry an ID for each request or collection run.

## 6. Public links and data stay stable
- A published event's address keeps working. If it must change, the old one redirects.
- Database changes go through migrations. An applied migration is never edited.

## 7. Easy for every parent
- Design for the phone first, with pages rendered on the server.
- Meet WCAG 2.2 level AA. Playful never means hard to read.
- Keep interface text separate from code, so English can be added.

## 8. Simple over clever
- Prefer the existing pattern in the codebase over a new one.
- No new framework, library category or service without an ADR.

## 9. Tested
- Access rights, personal data, deleting, publishing and the collection job are tested in full.
- Everything else has one automated test for each main behaviour. `## Test budget` in `AGENTS.md` says how much to test and what to run.
- Every bug fix has a test that fails without the fix.
- Tests don't depend on live external sites. Use saved sample pages for sources.

## High-risk areas (always Tier 3)
- Login, roles and Supabase access rules.
- Database migrations.
- Personal data, and anything about children.
- Rules that publish, approve, hide or delete events.
- Switching on a new source.
- Uploaded pictures and other content from organisers.
- Secrets, deployment, the pipeline and `.claude/`.
- Later: registration and payments.
