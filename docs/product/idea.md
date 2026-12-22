# Notes for /aidd:new-project: children's event platform

Input for the brainstorm. Only the "Decided" section is decided.

## Decided by the owner

- React with TypeScript (Next.js or Node are candidates; the full stack is not decided).
- Built from scratch. Both a real product and a test of the AIDD framework.
- Events are submitted by organisers.

## The idea, in the owner's words

The children's event platform is designed to connect parents with event organizers, making it easy to discover, register for, and manage events for kids. Organizers can create detailed event listings, track registrations, and communicate with participants, while parents can browse available activities, register their children, and receive notifications about upcoming events. The platform includes essential features like event management, email confirmations, and search filters, with future plans to introduce advanced functionalities such as online payments, subscriptions, reviews, and interactive maps. With built-in chat, geolocation services, and loyalty rewards, the platform aims to streamline event planning and enhance the experience for both organizers and attendees.

Features named:

- Registration and login for organizers and parents.
- Organizer profiles with information about them, contact details, past events, and ratings.
- Event management dashboard: create, edit, and delete events; view participant lists.
- Parents can browse events and register their children.
- Filters by date, category, age group, and location.

For the first version the owner picked: browse and search, organisers add events, registration or tickets, reminders and saved events.

## Suggestions from an earlier chat (NOT decided; challenge them)

- First complete loop: an organiser publishes an event, a parent finds it and registers a child, both get an email.
- Later: payments, subscriptions, reviews and ratings, map, chat, loyalty rewards.
- Store as little about children as possible; leave out health notes at first. Check GDPR.
- An admin approves organisers before their events are public.
- Stack candidate: Next.js full-stack with PostgreSQL, because parents will mostly find events through search engines. Alternatives: React app with a separate Node API; Next.js with Supabase.

## Open questions

- Market and languages (Bulgaria first?).
- Registration confirmed immediately, or approved by the organiser?
- Paid events in the first version: show the price and pay on site, or free events only?
- Hosting and budget.
