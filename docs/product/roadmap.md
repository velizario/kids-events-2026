# Roadmap

Status: approved 2026-12-22, amended 2026-12-22

Each slice is small and ends with something you can see working. The names are used as OpenSpec change names. Risk tiers are first estimates and are confirmed in each proposal.

**Tier 3** = database changes, login, access rules, personal data, or deployment. **Tier 2** = a normal feature.

## First version

### Before launch

| # | Slice | What someone can do afterwards | Depends on | Tier |
|---|---|---|---|---|
| 1 | `upcoming-event-list` | A parent opens the site and sees the next events on any day of the week as picture cards, sorted by start time. They load 25 at a time while scrolling. Uses sample events in the database. | – | 3 |
| 2 | `event-details` | A parent opens an event, sees all its details and follows a link to the organiser. They can share it, add it to their calendar or open directions. | 1 | 2 |
| 3 | `private-preview` | The owner opens the site on their own phone at a private address that search engines can't list. | 2 | 3 |
| 4 | `collect-first-source` | Real events from one official source appear without anyone typing them. Incomplete ones are skipped, and running it twice creates no duplicates. | 1, 3 | 3 |
| 5 | `event-filters` | A parent narrows the list by day (any day of the week), time of day, child's age, category, area and price. Events without an age appear separately, below the matches. | 1 | 2 |
| 6 | `submit-event` | The owner or a business fills in one simple form without an account, previews the event and sends it for approval. Spam is kept out. | 1, 3 | 3 |
| 7 | `approve-event` | The admin approves or rejects an event from an email. Approved events become public and the sender hears the result. | 6 | 3 |
| 8 | `keep-events-current` | A parent sees when an event was last checked. Changed events are updated and vanished ones are hidden or marked. The owner is told when a source stops working. | 4, 7 | 3 |
| 9 | `add-more-sources` | A parent sees events from 3 to 5 sources, with the same event shown once. The owner can switch a source off. | 4, 8 | 3 |
| 10 | `organiser-accounts` | An organiser signs up, confirms their email, logs in, submits events and sees their status. | 7 | 3 |
| 11 | `admin-controls` | The admin hides any event and blocks an organiser. | 7, 10 | 3 |
| 12 | `public-launch` | Anyone can find the site and its events through search engines, read the privacy notice and report a wrong listing. Visitors and clicks to organisers are counted without tracking cookies. | 2, 5, 9, 11 | 3 |

If venue permissions are slow, slices 6 and 7 can go before slice 4.

### Right after launch

| # | Slice | What someone can do afterwards | Depends on | Tier |
|---|---|---|---|---|
| 13 | `manage-own-events` | An organiser cancels an event at once, or sends a change for approval while the approved version stays visible. Until then they email the admin. | 10 | 3 |

Slice 13 finishes the first version.

## Technical work inside the slices

- **Slice 1, database tests:** add `npm run verify:db`, which tests who can read and change each table against local Supabase. The pipeline runs it on every pull request. `npm run verify` stays usable without Docker.
- **Slice 1, browser tests:** start using Playwright, because loading while scrolling only happens in a browser. The pipeline runs them on every pull request.
- **Slice 3, deployment:** the pipeline deploys after all checks pass, instead of the owner's machine.
- **Slice 4, end of the samples:** when real events arrive, remove the made-up events online, their loading in each deployment, and the notice that events are made up.
- **Slice 12, end of the trial:** remove the settings that keep the site out of search engines and its address from other sites, and the rule that the address must be secret.
- **Before slice 4, AI:** decide in an ADR whether collection uses AI and, if so, which service, cost limit and data rules. Start without AI where a page is structured enough.

## What the owner needs to do, and by when

| Before | Task |
|---|---|
| Slice 3 | Create a Supabase account and allow deployment to the Cloudflare account |
| Slice 4 | Get permission or cleared terms from at least one source. **Start now: replies may take weeks.** Collection can be built and tested earlier against saved sample pages. |
| Slice 7 | Choose the name and domain, create a Resend account and verify the domain |
| Businesses get the form | Check the terms for data stored in the US, and publish a privacy notice |
| Slice 12 | Get the legal points in the brief checked, and move Supabase to the paid plan |
| `paid-promotion` | Ask an accountant what is needed to issue invoices, set the prices, and agree how promoted events look |

## Go or no-go checks

- **After slice 4:** do real events look good enough without manual work? If not, revisit the sources before building more.
- **Before slice 12:** are there at least 40 upcoming events? If not, add sources, invite organisers or add events through the form.

## Later

In this order: `event-registration` (with participant lists, confirmation emails and notices to organisers), `paid-promotion`, `weekly-events-email`, `keyword-search`, `organiser-pages`, `events-map`, `saved-events`, `event-reminders` (then push notifications and a personal calendar), `vip-organiser-accounts`, `cinema-events`, `courses-and-clubs`, `birthday-venues`, `english-version`, `more-cities`.

Perhaps: `online-payments` (with electronic tickets and payment history), `reviews-and-ratings`, `organiser-messages`.

Left out: group chats for events, monthly packages for parents, loyalty points. The reasons are in the brief.
