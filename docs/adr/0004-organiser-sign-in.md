# ADR 0004: How organisers sign in

- **Status:** accepted 2026-12-24 under the owner's general approval for slices 7 to 13; to be confirmed by the owner
- **Date:** 2026-12-24
- **Deciders:** Claude, with the plan of `organiser-accounts`

This is the review that ADR 0002 asks for before organisers get accounts.

## Context

Organisers want to see what became of the events they sent. ADR 0001 chose Supabase for their login. Until now the site knows a sender only by the email address typed into the form.

## Decision

1. **A code by email, no password.** Supabase Auth sends the code and checks it. The first sign-in makes the account.
2. **Only a session that began with a code counts.** Anyone can use Supabase's public address to make an account with a password for a foreign address. So the database functions for organisers check in the token how the session began, that the address is confirmed, and that the session still exists.
3. **The Worker calls Supabase Auth directly**, with four small requests, and keeps the two tokens in one cookie that scripts can't read. `@supabase/ssr` would be a new dependency and keeps tokens where scripts can read them. The client in `supabase-js` tries again for up to 30 seconds, too long for a page.
4. **Supabase sends these emails itself**, through Resend's SMTP. This is apart from the site's own emails (ADR 0003): the Worker would need a privileged key to send the codes.
5. **Accounts are off until the setting `ORGANISER_ACCOUNTS` is `on`**, because the owner first has to set up the emails at Supabase.

## The collection job's key

The key of the daily collection belongs to Supabase's role `service_role`. Through Supabase Auth it can list, change and delete accounts, and so also sign in as any organiser. **We accept this.** Only GitHub's secrets hold it, only workflows on `main` get it, and an account holds nothing but an address and the state of that organiser's events. The way out, if accounts get more valuable: a key of the job's own, as the site has, with functions that accept it.

## Consequences

- Whoever can read an organiser's emails can sign in as them.
- Supabase counts tries by IP address. The Worker calls it for everybody, so all visitors share those limits: 30 requests for codes and 30 tries with codes in 5 minutes. The visitor's address could be passed on only with a privileged key, which the Worker must not have (ADR 0003). The owner can raise the limits.
- Texts of these emails are in Supabase's settings online. `supabase/templates/` has the copy to paste, which the local database uses.
- Custom SMTP needs a domain of our own at Resend.
