# Proposal: event-details

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 3, because it adds a database migration. The roadmap estimated 2.
- **Roadmap slice:** 2, `event-details`

## Why

A parent can see which events are coming, but not where they are, what they are about or how to book. This change gives every event a page that answers those questions and leads to the organiser.

Opening an event also means coming back to the list. Today that would lose the parent's place, and a list left open overnight still shows yesterday's events.

## What Changes

**Event page**
- Tapping a card opens the event at its own permanent address, `/events/<id>`.
- The page shows the picture, title, ages, price, all remaining dates and times, place, address, area, description and organiser. Whatever isn't known is shown as not stated.
- A button leads to the organiser's site.
- A parent can share the event, add any of its dates to their calendar, and open directions to the address.
- When no dates remain, the page still opens. It says so and shows the last date.
- An unknown or unpublished event gives a 404, and a database failure gives a 503.

**Event list**
- Going back from an event returns to the same place, with the cards that were already loaded.
- A list more than an hour old is refreshed when a parent returns to it, and starts from the top. If that fails, the old list stays with a notice that it may be out of date and a button to try again.
- An event with only a youngest age says "от 5 г." instead of "над 5 г.", which reads as "older than 5".

**Stored events**
- Five optional details are added: description, place, address, organiser and organiser link. The sample events get made-up values.

### Not in this change

- "Last checked", the link to the source and photos: slices 4 and 8. No event is collected yet, so there is nothing true to show.
- Data for search engines and counting clicks to organisers: slice 12.
- Refreshing an event page that was left open. Its dates are written out in full, so they can't be mistaken for today's.
- A map on the page.

## Capabilities

### New Capabilities

- `event-details`: what a parent sees on an event's page and can do from there: visit the organiser, share, add to a calendar and get directions.

### Modified Capabilities

- `event-list`: cards open events, returning keeps the place, an old list is refreshed, and the wording for a youngest age changes.
- `event-records`: the five new details and the rules for them.

## Impact

- **Code:** two new routes, the home page, the event card, Bulgarian texts, new shared code under `app/`, and tests.
- **New addresses:** `GET /events/<id>` and `GET /events/<id>/calendar.ics?start=<moment>`. The first is permanent under the constitution, section 6.
- **Database contract:** five optional columns and one read function. Additive and not breaking. The only consumer is this site.
- **Dependencies:** none added.
- **Outside services:** directions open Google Maps, and only when the parent taps the link. Nothing is sent before that.
- **Baseline:** not needed. `event-list` and `event-records` have living specs.
- **Existing tests that must change.** Approving this proposal approves these edits:
  - `tests/event-card.test.ts`: expects "над 5 г.", and has a test that a card is not a link. That test is replaced by one for the link. The card is rendered inside a router, because links need one.
  - `tests/home.test.ts`: the exact lists of links on a page must allow for the links on cards.
  - `tests/browser/app-test.ts`: its preparation step waits until the page has no links.
- **Documents:** `docs/architecture.md`, `AGENTS.md` and `README.md` follow with the code.
- **Other repos:** none.

## Assumptions to confirm in review

- **One hour** is the age at which a list is refreshed. It is short enough that finished events don't linger, and long enough not to lose a parent's place while they compare events.
- **A refreshed list starts from the top**, because the old place may no longer exist.
- **The address uses the event's ID**, not its title. Titles change and would need redirects.
- **The button says "Към сайта на организатора"**, not "Към билетите" as in the mockup, because we don't know that every event sells tickets. The mockup's "на човек" next to the price is left out for the same reason.
- **Calendar entries come as a standard calendar file**, which works without a Google account. An unknown end time stays unknown in the entry.
- **Directions need an address.** With only a place name the map could lead somewhere else, so there is no link.
- **The organiser is a public name**, such as a theatre or studio. Contact details are not stored.

## Open questions

None.

## Manual checks before merge

- On an iPhone and an Android phone: add a date to the calendar, share an event, and open directions.
- On a phone: scroll past 25 cards, open an event, go back, and check that the place is kept.
- Confirm that the database and browser jobs are green on the pull request.
