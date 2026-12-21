# Roadmap

Status: approved 2026-12-22

Each slice is small and ends with something you can see working. The names are used as OpenSpec change names. Risk tiers are first estimates and are confirmed in each proposal.

**Tier 3** = database changes, login, access rules, personal data, or deployment. **Tier 2** = a normal feature.

## First version

### Stage 1: parents can find events

| # | Slice | What someone can do afterwards | Depends on | Tier |
|---|---|---|---|---|
| 1 | `weekend-event-list` | A parent opens the site and sees this weekend's events as picture cards, sorted by start time. Uses sample events in the database. | – | 3 |
| 2 | `event-details` | A parent opens an event, sees all its details and follows a link to the organiser. They can share it, add it to their calendar or open directions. | 1 | 2 |
| 3 | `private-preview` | The owner opens the site on their own phone at a private address that search engines can't list. | 2 | 3 |
| 4 | `collect-first-source` | Real events from one official source appear without anyone typing them. Incomplete ones are skipped, and running it twice creates no duplicates. | 1, 3 | 3 |
| 5 | `event-filters` | A parent narrows the list by day, time of day, child's age, category, area and price. Events without an age appear separately, below the matches. | 1 | 2 |
| 6 | `keep-events-current` | A parent sees when an event was last checked. Changed events are updated and vanished ones are hidden or marked. The owner is told when a source stops working. | 4 | 2 |
| 7 | `add-more-sources` | A parent sees events from 3 to 5 sources, with the same event shown once. The owner can switch a source off. | 4, 6 | 3 |
| 8 | `public-launch` | Anyone can find the site and its events through search engines, read the privacy notice and report a wrong listing. Visitors and clicks to organisers are counted without tracking cookies. | 2, 5, 7 | 3 |

### Stage 2: organisers can take part

| # | Slice | What someone can do afterwards | Depends on | Tier |
|---|---|---|---|---|
| 9 | `organiser-accounts` | An organiser signs up, confirms their email, and logs in and out. | 8 | 3 |
| 10 | `submit-event` | An organiser fills in the form, previews the event, sends it and sees that it is waiting for approval. | 9 | 3 |
| 11 | `approve-event` | The admin approves or rejects an event from an email. Approved events become public and the organiser hears the result. | 10 | 3 |
| 12 | `manage-own-events` | An organiser cancels an event at once, or sends a change for approval while the approved version stays visible. | 11 | 3 |
| 13 | `admin-controls` | The admin hides any event and blocks an organiser. | 11 | 3 |

Slice 11 completes the organiser loop. Slice 13 finishes the first version.

## What the owner needs to do, and by when

| Before slice | Task |
|---|---|
| 3 | Create a Supabase account and allow deployment to the Cloudflare account |
| 4 | Get permission or cleared terms from at least one source. **Start now: replies may take weeks.** Collection can be built and tested earlier against saved sample pages. |
| 8 | Choose the name and domain, get the legal points in the brief checked, and move Supabase to the paid plan |
| 9 | Create a Resend account, verify the domain, and check the terms for data stored in the US |

## Go or no-go checks

- **After slice 4:** do real events look good enough without manual work? If not, revisit the sources before building more.
- **Before slice 8:** are there at least 40 upcoming events? If not, add sources or bring organisers forward.

## Later

In this order: `event-registration` (with participant lists, confirmation emails and notices to organisers), `weekly-events-email`, `keyword-search`, `organiser-pages`, `events-map`, `saved-events`, `event-reminders` (then push notifications and a personal calendar), `paid-promotion` (with VIP organiser accounts), `cinema-events`, `courses-and-clubs`, `birthday-venues`, `english-version`, `more-cities`.

Perhaps: `online-payments` (with electronic tickets and payment history), `reviews-and-ratings`, `organiser-messages`.

Left out: group chats for events, monthly packages for parents, loyalty points. The reasons are in the brief.
