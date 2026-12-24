# Design: organiser-accounts

## Context

ADR 0001 chose Supabase for organiser login. Its sign-in service already runs beside the database, locally too, but nothing uses it. Senders are known only by `contact_email` in `event_submissions`, which nobody can read through the public interface.

## Goals / Non-Goals

**Goals:** an organiser proves an email address and sees what was sent from it; as little personal data as possible; works without scripts; nothing changes for a site where it isn't set up.

**Non-Goals:** changing events, blocking, passwords, roles.

## Decisions

### 1. A code by email, no password
`signInWithOtp()` sends a code, `verifyOtp()` checks it. 8 digits, valid for 15 minutes. The page answers the same for every address, so nobody learns who has an account.

Considered: a password with a confirmation link. More pages (forgotten, changed), and passwords to protect. A link instead of a code: mail programs open links, and it opens in another browser than the one where the organiser started.

### 2. Only sign-ins with a code count
Supabase's public address also lets anyone make an account with a password for a foreign address, before its owner comes. So the database functions ask how the session began (`amr` in the token must have `otp`) and that the address is confirmed.

### 3. The session is a cookie that only the server reads
It holds Supabase's two tokens, `HttpOnly`, `Secure`, `SameSite=Lax`, with a name that starts with `__Host-`, for 30 days after the last visit. The server renews the token when it is about to run out. No `@supabase/ssr`: it keeps tokens where scripts can read them, and we need about 60 lines.

### 4. An organiser's events are those sent from their address
`my_events()` compares `contact_email` with the confirmed address, without capitals. No new column and no link between tables. Events sent without signing in are there too. Someone can send an event with a foreign address, as today; its owner then sees it, as they already get the email about it.

Considered: storing the account's ID with each event. More data, and older events would be missing.

### 5. Sending stays one path
The site calls `submit_event()` as before, as a visitor, with the account's address in place of a typed one. The rules and the limit stay the same. If the session has ended meanwhile, the event is still sent with the address that the form shows.

### 6. Events stay in the list as long as the sender's address is kept
That is 30 days after the last date. Accounts change nothing in it.

### 7. Deleting an account
`delete_my_account()` deletes the account, who sent each of its events, and the events that aren't published. Published events stay, without a sender. The page says so and asks once more.

### 8. Old accounts go by themselves
Every day: accounts without a visit for 24 months, and addresses that weren't confirmed within a day. Their events follow the rules for events.

### 9. A setting switches it on
`ORGANISER_ACCOUNTS=on`. Anything else means off: the pages answer 404 and no page links to them. Online, the owner first sets up Resend as Supabase's email service and the two Bulgarian templates in `supabase/templates/`.

### 10. The collection job's key
ADR 0002 asks for a review before this change. The key can manage login accounts. It stays: only GitHub has it, only workflows on `main` use it, and an account holds nothing but an address. ADR 0004 records it as a risk for the owner to accept, with the way out: a key of the job's own, like the site's.

## Personal data

| Data | Why | Who sees it | How long |
|---|---|---|---|
| Email address of the account | To sign in and to find its events | The organiser; the owner in Supabase | Until they delete it, or 24 months without a visit |
| Times of sign-in | To end sessions and delete old accounts | The owner in Supabase | As the account |
| Log of the sign-in service, with the address | Supabase writes it | The owner in Supabase | 30 days, or until the account is deleted |
| Session cookie | To stay signed in | The organiser's browser and the site | 30 days after the last visit, or until signing out |

Supabase also notes an IP address with a session. It is Cloudflare's, because the site calls it. Addresses never reach our logs.

## Failures and repeats

| What happens | Result |
|---|---|
| The code is wrong or too old | The page says so; the organiser can type again or ask for a new one |
| Codes are asked for too quickly, or too many on the whole site | The page says to wait. Supabase counts by address, and all visitors come from Cloudflare's, so 30 tries in 5 minutes are for everybody together |
| The sign-in service can't be reached | The page says so; nothing typed is lost |
| The session ended, or the account was deleted | My events leads to signing in |
| Signing out can't reach Supabase | The cookie is removed all the same |
| Two requests renew the token at once | Supabase accepts the old one for 10 seconds more |

## Rollback

Publish the previous version of the site, or switch the setting off. The functions and the job can stay. No existing data is changed.

## Risks / Trade-offs

- An email address is all that protects an account. That fits what it shows.
- Supabase sends the codes, so their texts are in its settings online, and a copy in the repository.
- The limit on tries is shared by all visitors. The owner can raise it.

## Decisions made while building

- **The Worker calls Supabase Auth with `fetch`, not with `supabase-js`** (the proposal expected the latter): its client tries again for up to 30 seconds. If wrong: one file to replace.
- **A fifth state, "no longer public"**, for an event that was published and then hidden. If wrong: one text.
- **The site accepts codes of 6 to 10 digits.** Supabase's documentation doesn't say where the length is set online, where 6 is the default. If wrong: one pattern.
- **Asking for a code too often leads to the page for the code**, because an earlier code may have arrived.
- **`ORGANISER_ACCOUNTS` is a plain variable at GitHub, not a secret:** as a secret, GitHub would hide every "on" in the log.
- **An address has at most 64 characters before the @.** The samples in two existing tests had longer ones, and now have long domains. The limits they check are the same.
- **The local database now confirms addresses, sends codes to a local mailbox, and allows many tries,** so that tests can sign in. Online, Supabase's own limits hold.
- **The page of an organiser's events and the browser tests were written together with the code,** so they weren't seen failing first. The rules about who sees what are proven in the database tests, which were.
- **Found in the review: the sign-in service keeps a log with addresses.** A trigger on `auth.users` empties it for a deleted account, and the daily job after 30 days. If the hosted database refused this right, deleting an account would fail; the guide has the owner try it before telling anybody.
- **Not tested online:** the emails through Resend, the names of menus, and how long signing in takes there.
