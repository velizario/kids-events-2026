# Proposal: upcoming-event-list

- **Ticket:** none (NOKEY)
- **Type:** feature
- **Risk tier:** 3, because it adds the first database tables, their access rules and pipeline jobs
- **Roadmap slice:** 1, `upcoming-event-list` (first planned as `weekend-event-list`)

## Why

Parents in Sofia have no quick way to see what their child could do next, on a free Friday afternoon as much as on a Saturday. This is the first slice a parent can use, and it sets up the stored events and access rules that every later slice builds on.

## What Changes

- The home page lists the next events from now on, soonest first, as picture cards grouped by day. It replaces "Подготвяме сайта."
- **Every day of the week works the same way.** Weekend days only look different.
- The list comes 25 cards at a time. More load by themselves as the parent scrolls, without a button. If loading fails, the cards stay and the parent can try again.
- Without scripts, or for a search engine, a normal link leads to the next 25.
- An event with several performances on one day gets one card for that day, with all remaining times.
- An event stays in the list until it ends. If its end time is unknown, it leaves when it starts.
- Missing age, price or area is shown as not stated, never guessed.
- Events and their dated performances are stored in the database. Visitors can read published events only. Nobody can add, change or delete events through the public database interface yet.
- When events can't be loaded, the page answers with an error (503) instead of an empty list.
- Made-up sample events for the local database.
- `npm run verify:db` tests the database, and `npm run verify:browser` tests scrolling in a real browser. New pipeline jobs run both on every pull request. `npm run verify` still works without Docker or a browser.

### Not in this change

- Opening an event, organiser links, address and description: slice 2. Until then cards are not links.
- Filters, including choosing a day: slice 5.
- Real events, photos, "last checked" and source links: slices 4 and 8.

## Capabilities

### New Capabilities

- `event-list`: which events a parent sees on the home page, in what order, how more are loaded, and what each card says.
- `event-records`: what is stored about an event and its performances, and who can read or change it.

### Modified Capabilities

None.

## Impact

- **Code:** the home page, new event code under `app/`, Bulgarian texts, tests, `package.json` scripts, and a new workflow file.
- **New address:** `GET /upcoming-events` returns the next cards as data. Only our own page uses it.
- **Database contract:** two new tables and one read function, additive and not breaking. The only consumer is this site.
- **New development dependency:** `@playwright/test` 1.66.1, the version in ADR 0001. The owner agreed on 2026-12-22 to add it in this slice instead of slice 2.
- **Existing behaviour without a spec:** the skeleton home page has no living spec. The owner accepted this for the skeleton on 2026-12-22, and this change replaces the page's content.
- **An existing test needs a different setup.** `tests/site.test.ts` expects the home page to answer 200 while the database can't be reached. That was right for a page with no data, but would now hide a failure. The test keeps its assertions and gets a stand-in database; a new test covers the 503. Approving this proposal approves that edit.
- **Documents:** the brief and roadmap are already updated on this branch, with the owner's agreement. `AGENTS.md`, `README.md` and `docs/architecture.md` follow with the code.
- **Other repos:** none.

## Assumptions to confirm in review

- The 25 counts cards. A show playing on Friday and Saturday is two cards.
- The list has no end date: it runs until there are no more published events.
- Cards show the end time when it is known (for example 10:00–18:00), so parents can judge an event that has already started.
- An event lasting several days, such as a festival, is stored as one performance per day.
- Pictures are a coloured block with an emoji per category, as in the approved mockup. The categories are theatre, workshop, concert, museum, festival, sport and other.
- `AGENTS.md` asks for a schema to validate input, but choosing a library needs an ADR. The only input here is a page number and a time, so this change checks them by hand and leaves the library to slice 6, `submit-event`.

## Open questions

None.

## Manual checks before merge

- Scroll through the sample events on a real phone or a phone-sized screen.
- Confirm that the database and browser jobs are green on the pull request.
