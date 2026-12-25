# Product brief: children's events in Sofia

Status: approved 2026-12-21, amended 2026-12-22 and 2026-12-25

Calls marked **Proposed** were made by Claude and are open to correction. Everything else was said or accepted by the owner.

## The idea

A website where parents in Sofia quickly find a suitable event for their child, with a much better experience than today's sites. Events are collected automatically from official sources, and organisers can submit their own through a simple form or an account.

## Users and their problem

- **Parents** of children up to 12. The owner struggled for years to find events for a daughter aged 4 to 7: there were few sites, poorly structured and hard to use.
- **Organisers** (theatres, museums, workshops) who want to reach those parents. Sofia Plays charges for most listings; submitting here is free.
- **The admin** (the owner), who approves submitted events. Collection needs no data entry; the admin can add an event through the same form when there are too few.

**Competitors** (checked 2026-12-21). Clubcheta lists roughly 35-40 Sofia events and filters by date, age and type. Sofia Plays claims about 30,000 users a month and has age, type and free-only filters plus a map. Filters alone won't set us apart. **Proposed** advantages: speed on a phone, clear and recently checked details, area and time-of-day filters, and free submission.

## Goals and how we'll know

The owner's measures are visitors and, later, revenue. The owner agreed the visitor and revenue targets in the "continue if" column. The 20% link rate, the "reconsider if" column and the launch targets below the table are **Proposed**.

| When | Continue if | Reconsider if |
|---|---|---|
| 6 months after launch | 3,000 visitors a month, 20% of them opening an organiser's link | under 500 a month and not growing |
| 12 months after launch | revenue of €200 a month | no business has paid for anything |

From launch: at least 40 upcoming events at any time, and under 30 minutes of admin work a week.

## The first version

1. A scheduled job collects events from 3 to 5 official sources whose terms are cleared. Events with the required details are published automatically; the rest are skipped.
2. A parent opens the site on a phone, without an account, and sees the next events, soonest first. Weekdays and weekends count the same; weekends may only look different. More events load as they scroll.
3. They filter by day (any day of the week), time of day, child's age, category, area and price. Results are sorted by start time.
4. They open an event: short description, address, ages, price, organiser and when it was last checked. They can share it, add it to their calendar or open directions.
5. They follow a link to the organiser or original source to book.
6. A business, or the admin, submits an event through one simple form without an account. The admin approves or rejects it from an email, and the sender hears the result.
7. An organiser can also create an account, submit events while logged in and see their status. They cancel an event at once, or send a change for approval.

All of this is ready before the public launch.

**Content:** dated events for children up to 12: theatre, workshops, concerts, museums, festivals, sport.
**Language:** Bulgarian, built so that English can be added.
**Style:** playful but professional. Large cards in soft colours with one large rounded corner, our own drawings, and the Sofia Sans font. The rules are in [`docs/design.md`](../design.md). An older [sketch](mockups/weekend-list.html) still shows the first idea of the event page; its list is replaced.

## Later

- **First:** registration on our site.
- **Second:** paid promotion (see below).
- **Then:** a weekly email of suitable events, keyword search, organiser pages, a map, saved events and reminders, VIP organiser accounts, cinema, courses and clubs, birthday venues, English, other cities.
- **Perhaps:** online payments with tickets, reviews and ratings, messages between organisers and parents.
- **Left out:** group chats for events, because they need constant moderation; monthly packages for parents and loyalty points, because they only make sense once tickets are sold here.

### Paid promotion

1. A logged-in business clicks "Promote this event" on its own approved event, picks 1 or 2 weeks and sees the price.
2. The admin gets an email with the event, period and contact details. The business gets an automatic reply with the next steps.
3. The admin sends an invoice, and the business pays by bank transfer.
4. The admin clicks "Paid, start promotion". The event moves up the list, labelled as promoted, until the last day.

A promoted event must still match the parent's filters. Card payment can come later if invoices become a chore.

## Out of scope for the first version

Parent accounts, any data about children, bookings and payments on our site, and scraping competitors' sites.

## Roles and permissions

| Role | Can do |
|---|---|
| Visitor | Browse, filter and open published events; submit an event through the form |
| Organiser | Submit, change and cancel their own events; see their status |
| Admin | Approve or reject events, hide any event, block an organiser, switch a source off |

## Business rules

- A submitted event is public only after the admin approves it, whoever sent it.
- Cancelling takes effect at once. Other changes wait for approval, and the approved version stays visible.
- A collected event needs a title, date and time, place, source link, and either an age or a clear sign from the source that it is for children. Otherwise it is skipped.
- An event without an age shows "age not stated". When a parent filters by age, these events are listed separately, below the matches.
- A source stays switched off until its terms are clear. The owner emails each venue once to ask for permission, including for photos. The email says openly that the site will sell promotions.
- Collected events are rechecked regularly (**Proposed:** daily). Dates that disappear from a source disappear from the site, and the event's page stays.
- The same event from two sources appears once (**Proposed**).
- An event leaves the list when it ends, or when it starts if its end time is not known.
- Collected events use facts, our own short description, a link to the source, and our own illustrations unless we have permission for a photo.

## Personal data and legal points

To check, not legal advice:

- **Per source:** terms of use, robots.txt, copyright in texts and images, and EU database rights. Record the result before a source is switched on.
- **GDPR:** organisers' names and contact details, including any on collected pages or sent through the form; privacy notice, retention and deletion.
- **Cookies:** use visitor statistics that need no tracking cookies if possible.
- **Platform duties:** which Digital Services Act and consumer rules apply, such as a way to report a listing and labels on paid placement.
- **Selling promotions:** what is needed to issue invoices, such as a registered company. Ask an accountant before the first sale.
- **Descriptions written with AI:** accuracy, and whether they need a label.

No data about children is collected. This must be reviewed before registration is added.

## Open questions

1. **Which sources say yes, and are there enough events?** The count below suggests these venues alone won't reach 40, so more sources, organisers or manual entries are needed. Muzeiko is not counted on: its terms say non-commercial use.
2. **Product name and domain.**
3. **How promoted events look.** To settle with a sketch before `paid-promotion`: the label's wording and colour, where they sit in the list, how many show at once, and whether the event page is labelled too. **Proposed:** the same card as other events with a clear "Promoted" label, and at most two at the top of a list.
4. **Sold-out events:** show, mark or hide them? 8 of the opera's 10 performances below were sold out. **Proposed:** mark them when the source says so. Decide before `collect-first-source`.

### Event count, 22 December 2026 to 18 January 2027

Read from the venues' sites on 2026-12-22. This is a holiday period, so it may not be typical.

| Venue | Different events | Dated performances | Events that state an age |
|---|---|---|---|
| Puppet theatre | 12 | 20 | 12 |
| Opera (its children's category) | 6 | 10 | 5 |
| City library (December only; no January programme found) | 4 | 4 | 0 |
| **Total** | **22** | **34** | **17** |
| Muzeiko, 22 December only (not in the total) | 8 | 15 | 7 |

- Muzeiko's site began refusing requests (error 429), so its other days were not counted.
- The library's four are family films in its children's programme. Counting them as children's events is our reading.
- The puppet theatre and opera list nothing between 1 and 8 January.
- The puppet theatre's Bulgarian text arrived garbled, probably because of an older text encoding. Collection must handle this.

## Noted for phase 2

React with TypeScript is decided. The owner suggests a separate collection script on a schedule and wants AI used where it helps. Being found through search engines matters. Hosting and budget were settled in `docs/adr/0001-tech-stack.md`.
