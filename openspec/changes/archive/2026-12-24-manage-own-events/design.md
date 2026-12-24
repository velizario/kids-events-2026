## Context

A sent event is a row in `events` with one in `event_submissions`, which holds the sender's address and the decision. `submit_event()` checks and stores it, `decide_submission_as_admin()` decides, and a trigger queues the emails. Organisers prove their address with a code; `organiser_email()` gives it.

## Goals / Non-Goals

Goals: nothing becomes public that the admin didn't read; an event keeps its address; nobody touches the events of others.
Non-goals: see the proposal.

## Decisions

**A change is a submission of its own** that points to the event it changes: `event_submissions.changes_event`. Its details are in an unpublished row of `events`, like those of any sent event. So the checks, the hourly limit, blocked senders, the queue of emails, the link for deciding and the daily deletion work as they are. Approving copies the details and dates into the original. Alternative: a JSON column with the pending version. Refused: each of those parts would need a second way.

**What waits is never altered.** A changed text under a link that the admin has already opened could be approved unread. So a waiting event can only be withdrawn, and one change waits at a time; to correct it, one withdraws it.

**Withdrawing is a decision,** `withdrawn`, not a deletion. Deleting would free a place under the hourly limit, and a program could make the site send emails without end. The row goes with the daily deletion.

**Cancelling is `events.cancelled_at`,** apart from `is_published`: the admin's hiding and the organiser's cancelling don't undo each other. Taking it back needs no approval, because it shows only what was approved.

**A row that holds a change can never be published,** also not by hand in Supabase: a trigger refuses it. Otherwise the event would be there twice.

**Order of locks:** the event first, then its change, in every function.

**The same details may be sent again** after a decision, a withdrawal or a change: the fingerprint that recognises a repeat is altered then, as when a block ends.

**Pages:** `/my-events/<id>` with what can be done, `/my-events/<id>/change` with the form. Buttons are on their own page with an explanation, not in the list, where a slip would cancel an event.

## Decisions made while building

- **The dates in the form for a change replace all earlier ones,** and it is filled in with coming dates only. The form takes no past dates. Cost if wrong: the page of a series loses the dates that are over, which it doesn't show anyway.
- **A session that ends while someone fills in a change gives a notice, not the sign-in page.** What was typed stays, and they sign in in another tab. Cost: one more step for them.
- **The email about a change says only that the description differs,** not how: the old text can have 2,000 characters. The page for deciding shows both.
- **The public version in that email is without the dates that were over when the change was sent.** So the email stays the same when it is tried again; otherwise the email service would refuse it.
- **Withdrawing an event leads back to the list,** because the event has no page any more; withdrawing a change stays on the event's page.
- **For a change, the link to the admin's page leads to the public event,** where the admin can hide it or block the sender.
- **When an event's submission is deleted, its changes go too,** 30 days after the event's last date, also one that still waits. Otherwise the sender's address would outlive what the privacy notice promises. Cost: a change that nobody decided on for a month is lost.
- **A change that can't be sent keeps what was typed** (another one waits, or the event was cancelled, hidden or is over). An earlier try may have been stored with other details, and a silent return to the event's page would hide that.
- **The email about an accepted change leads to the organiser's own page of the event,** which also works if the admin has hidden the event.
- **A refused change can't be accepted later in Supabase,** unlike a refused event. The organiser sends it again. Cost: an email when the admin made a mistake.

## Personal data

Nothing new. A change holds the same as a sent event, and goes with it: at the latest 30 days after the event's last date, or with the account.

## Risks / Trade-offs

- An organiser can cancel or bring back an event over and over. → Only their own, and only what was approved.
- A cancelled event that a source also lists appears again from the source. → The source then says that it takes place.
- Approving a change of a hidden event keeps it hidden. → The admin's page says so.

## Migration Plan

One migration. No existing row changes. The site from before runs on it: it ignores the new fields and shows a cancelled event as usual for the minutes until the new one is online. Back: deploy the previous version; nothing has to be undone in the database.

## Open Questions

None.
