# Proposal: manage-own-events

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 3. It changes the database, access rules and the rules that publish events.
- **Roadmap slice:** 13, `manage-own-events`
- **Agreement:** on 2026-12-24 the owner approved building slices 7 to 13 without being asked, with every design choice and plan approval left to Claude. All choices here are **proposed** until the owner has read them.
- **Stacked on:** `public-launch`, which isn't merged yet.

## Why

An organiser whose event is cancelled or moved has to email the admin, and until the admin acts parents see something wrong. Cancelling can't wait. A change can, because the admin approves what becomes public.

## What Changes

- **Cancelling at once:** a signed-in organiser cancels their own published event. It leaves the list, and its page stays and says that it is cancelled. They can take this back.
- **Withdrawing** an event, or a change, that still waits for a decision.
- **Sending a change:** the form opens with the event's details. The admin decides on the change as on an event. Until then, and after a refusal, the approved version stays public. An approved change appears at the same address.
- **The admin's email and page** say that it is a change, and which details differ.

### Not in this change

- Changing an event that still waits: the organiser withdraws it and sends it again. Otherwise the admin could approve something other than they read.
- Cancelling only one of several dates: that is a change.
- Telling parents who added the event to their calendar: the site doesn't know them.
- Changing collected events. Their source decides.

## Capabilities

### New Capabilities

- `organiser-events`: cancelling, withdrawing and changing one's own events.

### Modified Capabilities

- `event-details`: the page of a cancelled event.
- `event-list`: cancelled events aren't listed.
- `event-approval`: deciding on a change.
- `organiser-accounts`: new states in the organiser's list.

## Impact

- One migration: two columns, changed functions, three new functions for organisers.
- New pages under `/my-events/<id>`; the form for sending events is shared.
- `docs/deployment.md`, `docs/architecture.md`, the terms.
