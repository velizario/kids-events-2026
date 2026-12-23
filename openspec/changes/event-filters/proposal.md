# Proposal: event-filters

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 3, because it replaces a database function in a migration and changes what is logged. The roadmap estimated 2.
- **Roadmap slice:** 5, `event-filters`

## Why

Since real events are online, a parent has to scroll through all of them to find one that suits their child and their free days. This change lets them narrow the list to what fits.

## What Changes

**Filters above the list**
- **Day:** one or more days of the week, Monday to Sunday.
- **Time of day:** one or more of morning (before 12:00), afternoon (12:00 to 16:59) and evening (from 17:00), by start time.
- **Child's age:** one age from 0 to 12.
- **Category:** one or more of the seven that exist.
- **Area:** one of Sofia's 24 districts.
- **Price:** free, up to 10 €, or up to 20 €.

Different filters narrow each other. Several choices within one filter widen it: Saturday and Sunday means either day.

**Events that may not match**
- An event that doesn't state its age, area or price, when the parent filters by it, isn't hidden. It comes in a part of its own below the matches, with a line that explains why. The brief asks for this for ages; here it holds for all three.

**Around it**
- The choice is in the page's address, so it can be bookmarked, shared and gone back to. We don't remember it between visits.
- It works without scripts, and loading more, returning from an event and refreshing an old list keep the choice.
- When nothing matches, the page says so and offers to clear the filters.
- Cloudflare's logs stop recording what comes after `?` in an address, because the child's age is there.

### What a parent will notice today

The puppet theatre states neither area nor price. Until other sources come, choosing an area or a price gives no certain match, and lists the theatre's events in the lower part. The owner chose this on 2026-12-23 over adding these two filters later.

### Not in this change

- Choosing one date, or a period.
- Several ages at once.
- Keyword search, sorting and a map.
- How many events match.
- The areas of the theatre's two halls. The site states only what the source states.

## Capabilities

### New Capabilities

- `event-search`: how a parent narrows the event list, what counts as a match, and what happens with events whose details aren't known.

### Modified Capabilities

- `event-list`: the list depends on the chosen filters, can have a second part, and a card shows only the times that match.

## Impact

- **Code:** the home page, the endpoint for more events, a new filter panel, Bulgarian texts, shared code under `app/`, and tests.
- **Addresses:** `/` and `/upcoming-events` accept `day`, `time`, `age`, `category`, `area` and `price`. Additive; addresses without them work as before.
- **Database contract:** `upcoming_event_cards` gets six optional inputs and one more column. Not breaking: its only consumer is this site, and the version online keeps working with the new function. No stored data changes.
- **Configuration:** one logging setting in `wrangler.jsonc`.
- **Sample events:** one has the area "Студентски град", which isn't a district. It becomes "Студентски".
- **Dependencies:** none added.
- **Baseline:** not needed. `event-list` has a living spec.
- **Existing tests that must change.** Approving this proposal approves these edits, and no others:
  - `tests/db/upcoming-event-cards.test.ts`: the function's signature in the test of who may call it, and the new column in the two tests that compare a whole card.
  - `tests/browser/event-list.spec.ts` ("the keyboard focus is shown around the whole card") and `tests/browser/event-list-return.spec.ts` ("fits, and hides neither the focus nor the loading bar"): one more press of Tab, because the filter panel comes before the first card.
- **Documents:** `docs/architecture.md`, and `AGENTS.md` where it describes the home page.
- **Other repos:** none.

## Assumptions to confirm in review

- **Limits:** the day changes at 12:00 and 17:00, and the price steps are 10 and 20 €.
- **"Up to 10 €" looks at the lowest price.** An event for 7,50 to 12 € matches, because there is a ticket for it.
- **"Free" means free for everyone,** as on the card. An event "from 0 €" goes to the lower part.
- **An event "from 4" suits a child of 12,** because the source gives no upper limit.
- **A card shows only the times that match.** With "morning" chosen, an event at 11:00 and 16:00 shows 11:00. The event's page still shows all its dates.
- **The panel is closed at first,** so that events stay at the top of the screen. The chosen filters are always written out above the list.
- **Choices apply with a button,** not at each tap, so a parent can choose several without waiting.

## Manual checks before merge

- None: the site online doesn't change before the merge.

## Manual checks after merge

- On a phone, choose Saturday and Sunday and the child's age, scroll, open an event and go back.
- Choose an area, and see that the theatre's events are in the lower part with the explanation.
- In Cloudflare's logs, see that the address of a filtered list has nothing after `?`.
