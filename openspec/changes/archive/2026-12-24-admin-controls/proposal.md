# Proposal: admin-controls

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 3. It adds the role of the admin, access rules, personal data and rules that hide events.
- **Roadmap slice:** 11, `admin-controls`
- **Agreement:** on 2026-12-24 the owner approved building slices 7 to 13 without being asked, with every design choice and plan approval left to Claude. All choices here are **proposed** until the owner has read them.
- **Stacked on:** `organiser-accounts`, which isn't merged yet.

## Why

When something wrong is public, the admin has to find an ID in Supabase and paste SQL, and a collected event can't be hidden this way at all. Nothing stops somebody who keeps sending junk. The admin needs one page that works on a phone.

## What Changes

- **The admin signs in like an organiser**, with a code sent to the address in `ADMIN_EMAIL`. Only that address opens the admin's pages. For everybody else they don't exist.
- **An overview:** events that wait for a decision, a search over all events, the sources with their switches, and the blocked senders.
- **Hiding any event and showing it again**, also collected ones. A hidden event stays hidden when it is collected again.
- **Blocking a sender:** waiting events are refused, new ones too, and on request the published ones are hidden. The sender hears by email that their events are refused, and why. The admin can end a block. It ends by itself after 12 months.
- **Switching a source on or off** from the page. A source without a recorded permission can't be switched on.
- **The privacy notice** says what is kept about a blocked sender.

### Not in this change

- Changing an event's details, or publishing one that was refused: the guide's texts for Supabase stay for that.
- Several admins, blocking by IP address or domain, a history of what the admin did.
- Hiding without organiser accounts switched on: the texts for Supabase stay for that too.

## Capabilities

### New Capabilities

- `admin-controls`: who the admin is, the overview, hiding, blocking, and switching sources.

### Modified Capabilities

- `event-submission`: an event from a blocked sender is refused at once.
- `event-collection`: the admin's page has the switch, and a source needs a recorded permission for it.
- `privacy-notice`: blocked senders.

## Impact

- Database: one migration with two tables, one column, functions and a deletion job. The site before it keeps working.
- Site: `/admin` and `/admin/events/:eventId`; a link from the decision page and from my events.
- Deployment: stores the hash of the admin's address in the database, only when accounts are on.
