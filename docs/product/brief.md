# Product brief: children's events in Sofia

Status: approved 2026-12-21

Calls marked **Proposed** were made by Claude and are open to correction. Everything else was said or accepted by the owner.

## The idea

A website where parents in Sofia quickly find a suitable event for their child, with a much better experience than today's sites. Events are collected automatically from official sources, and organisers can submit their own.

## Users and their problem

- **Parents** of children up to 12. The owner struggled for years to find events for a daughter aged 4 to 7: there were few sites, poorly structured and hard to use.
- **Organisers** (theatres, museums, workshops) who want to reach those parents. Sofia Plays charges for most listings; submitting here is free.
- **The admin** (the owner), who approves organisers' events and does no data entry.

**Competitors** (checked 2026-12-21). Clubcheta lists roughly 35-40 Sofia events and filters by date, age and type. Sofia Plays claims about 30,000 users a month and has age, type and free-only filters plus a map. Filters alone won't set us apart. **Proposed** advantages: speed on a phone, clear and recently checked details, area and time-of-day filters, and free submission.

## Goals and how we'll know

The owner's measures are visitors and, later, revenue above €500 a month. The owner agreed the visitor and revenue targets in the "continue if" column. The 20% link rate, the "reconsider if" column and the launch targets below the table are **Proposed**.

| When | Continue if | Reconsider if |
|---|---|---|
| 6 months after launch | 3,000 visitors a month, 20% of them opening an organiser's link | under 500 a month and not growing |
| 12 months after launch | revenue of €500 a month | no business has paid for anything |

From launch: at least 40 upcoming events at any time, and under 30 minutes of admin work a week.

## The first version

1. A scheduled job collects events from 3 to 5 official sources whose terms are cleared. Events with the required details are published automatically; the rest are skipped.
2. A parent opens the site on a phone, without an account, and sees this weekend's events.
3. They filter by day, time of day, child's age, category, area and price. Results are sorted by start time.
4. They open an event: short description, address, ages, price, organiser and when it was last checked. They can share it, add it to their calendar or open directions.
5. They follow a link to the organiser or original source to book.
6. An organiser creates an account and submits an event. The admin approves or rejects it from an email, and the organiser hears the result.

**Content:** dated events for children up to 12: theatre, workshops, concerts, museums, festivals, sport.
**Language:** Bulgarian, built so that English can be added.
**Style:** playful but professional. The list uses large picture cards, which look inviting even while there are few events. Sketch: `docs/product/mockups/weekend-list.html` (list B and the event page).

## Later

- **First:** registration on our site.
- **Then:** a weekly email of suitable events, keyword search, organiser pages, a map, saved events and reminders, paid promotion including VIP organiser accounts (always labelled as paid), cinema, courses and clubs, birthday venues, English, other cities.
- **Perhaps:** online payments with tickets, reviews and ratings, messages between organisers and parents.
- **Left out:** group chats for events, because they need constant moderation; monthly packages for parents and loyalty points, because they only make sense once tickets are sold here.

## Out of scope for the first version

Parent accounts, any data about children, bookings and payments on our site, manual entry of events by the admin, and scraping competitors' sites.

## Roles and permissions

| Role | Can do |
|---|---|
| Visitor | Browse, filter and open published events |
| Organiser | Submit, change and cancel their own events; see their status |
| Admin | Approve or reject events, hide any event, block an organiser, switch a source off |

## Business rules

- An organiser's event is public only after the admin approves it.
- Cancelling takes effect at once. Other changes wait for approval, and the approved version stays visible.
- A collected event needs a title, date and time, place, source link, and either an age or a clear sign from the source that it is for children. Otherwise it is skipped.
- An event without an age shows "age not stated". When a parent filters by age, these events are listed separately, below the matches.
- A source stays switched off until its terms are clear. The owner emails each venue once to ask for permission, including for photos.
- Collected events are rechecked regularly (**Proposed:** daily). One that disappears from its source is hidden or marked "check with the organiser".
- The same event from two sources appears once (**Proposed**).
- Past events leave the list automatically (**Proposed**).
- Collected events use facts, our own short description, a link to the source, and our own illustrations unless we have permission for a photo.

## Personal data and legal points

To check, not legal advice:

- **Per source:** terms of use, robots.txt, copyright in texts and images, and EU database rights. Record the result before a source is switched on.
- **GDPR:** organisers' names and contact details, including any on collected pages; privacy notice, retention and deletion.
- **Cookies:** use visitor statistics that need no tracking cookies if possible.
- **Platform duties:** which Digital Services Act and consumer rules apply, such as a way to report a listing and labels on paid placement.
- **Descriptions written with AI:** accuracy, and whether they need a label.

No data about children is collected. This must be reviewed before registration is added.

## Open questions

1. Which sources say yes? Checked 2026-12-21: the puppet theatre, Muzeiko, the opera and the city library look usable, but ages are often missing and Muzeiko's terms say non-commercial use. These four probably fall short of 40 different events, so more sources or early organisers are needed.
2. Product name and domain.
3. Hosting and budget (phase 2).

## Noted for phase 2

React with TypeScript is decided. The owner suggests a separate collection script on a schedule and wants AI used where it helps. Being found through search engines matters.
