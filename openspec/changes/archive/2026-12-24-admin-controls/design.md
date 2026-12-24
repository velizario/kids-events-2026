# Design: admin-controls

## Context

The admin decides on sent events through a secret link in an email (`event-approval`). Everything else happens with SQL texts from `docs/deployment.md`. Since `organiser-accounts` the site can prove who owns an address, and `ADMIN_EMAIL` already names the admin.

**Goals:** the admin can act from a phone; the database decides who the admin is; as little as possible about a blocked person.

**Non-Goals:** several admins, roles, changing an event's details, a history.

## Decisions

### 1. The admin is the one address in `ADMIN_EMAIL`, and the database knows it
A deployment stores its SHA-256 with `set_site_admin()` beside the site's key, only when accounts are on, and removes it otherwise. The address itself stays out of the database and out of the deployment's commands. `check_admin()` asks `organiser_email()` first (a session that began with a code, see ADR 0004) and then compares. It raises `KE003` for a signed-in person who isn't the admin, so that the site can answer 404 to them and lead others to signing in.

Considered: a secret link for the admin, as for decisions. It would be one link that opens everything, in an email, for ever. A check in the Worker: it doesn't check the token's signature.

### 2. One function for each step, for the role `authenticated`
`is_admin`, `admin_overview`, `admin_find_events`, `admin_event`, `admin_show_event`, `admin_block_sender`, `admin_unblock_sender`, `admin_switch_source`. Each calls `check_admin()` first. No table gets a right.

### 3. Hiding is `is_published = false`, as in the guide today
Collecting never touches `is_published`, so a hidden event stays hidden. Showing again needs a collected event, or a sent one that was approved. If an event was published by hand in Supabase, hiding it stores the approval, without an email: otherwise it would wait for a decision again.

### 4. Blocking goes by address, without capitals
`blocked_senders` holds the address, the day and the reason. A trigger on `event_submissions` refuses what comes from there, before it is stored; the existing trigger then plans the email with the result, and none for the admin. That email goes out at most once a day for an address, because anyone can type a stranger's address into the form. When a block ends, what it refused can be sent again: its fingerprints are changed. `submit_event()` stays as it is. Blocking takes the same lock as sending, so an event can't slip between.

The admin names the event, not the address, so no address is typed or sent. The reason comes from the site's texts. Other spellings of one mailbox (dots, `+`) count as other addresses: whoever wants to get around a block can also make a new mailbox.

Considered: telling the sender on the form. Anyone could then test which address is blocked.

### 5. A permission is also in the database
`collection_sources.has_permission` says whether a source may be switched on from the page. It follows `permittedOn` in `collector/sources.ts`, which stays the lock for the job. A database test compares both, so a new permission needs a migration with it.

### 6. Two pages
`/admin` with the overview and the search (`?q=`), and `/admin/events/:eventId` with one event and its steps. A waiting event links to the decision page that exists already. The decision page links to the event's admin page, because junk shows itself there first. Signing in accepts `?next=` only for these two addresses.

## Personal data

| Data | Why | Who sees it | How long |
|---|---|---|---|
| Address of a blocked sender, day, reason | To refuse what comes from there. Legitimate interest: keeping junk out | The admin | 12 months, or until the admin ends the block |
| SHA-256 of the admin's address | To know the admin | Nobody through the site | While it is in the settings |

Deleting an account doesn't end a block, or it would be the way around it.

## Failures and repeats

| What happens | Result |
|---|---|
| A step is sent twice | The same result as once |
| The database doesn't answer | The page says that the step isn't confirmed |
| The source is switched off during its collection | The collection stores nothing, as today |
| An event is sent while its sender is blocked | It is refused: both take the same lock |

## Rollback

The site before this change ignores the new tables. Blocks would still work; to end them all, empty `blocked_senders`.

## Risks

- **Whoever reads the admin's mailbox is the admin.** That is so today with the links for decisions.
- **A wrong block hits an honest sender.** They hear the reason by email and can write back.

## Decisions made while building

- **The database holds only the SHA-256 of the admin's address.** An existing test forbids anything but hashes among the deployment's commands, and it stores less. If wrong: one function.
- **A block's reason is one fixed text of the site,** not typed by the admin, so that a hasty click sends nothing regrettable. If wrong: a text field.
- **A waiting event that is refused by a block can't be brought back on the page,** because the first decision stands. The guide's text for Supabase publishes it.
- **Blocking and hiding write no history.** If wrong: a table.
- **Three existing tests about the deployment's SQL have new expected texts,** because the same command now also stores the admin.
- **The tests in the browser were written after the pages,** which the tests of the server had covered first.
