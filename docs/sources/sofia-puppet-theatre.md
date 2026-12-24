# Source: Sofia Puppet Theatre

Столичен куклен театър, <https://sofiapuppet.com>. No personal details belong in this file.

## Permission

The theatre agreed in writing on 2026-12-23, as the owner reported. The owner keeps the letter. It allows:

- showing its events on a site that will sell promotions
- using its photos, which the site doesn't do yet
- using its texts about the shows

## What was checked on 2026-12-23

- **robots.txt:** everything is allowed for `*`. Many AI crawlers are refused, and rights for AI training are reserved. We use no AI (`docs/adr/0002-event-collection.md`).
- **Terms:** no terms of use were found on the pages we read, only "Всички права запазени" ("All rights reserved").

## What we collect

- The programme of the current month and the next two, and the page of each show in it, once a day and five seconds apart.
- Title, date, time, hall, youngest age, the text about the show and the link to its page.

## What we leave out

- Names of authors and performers.
- Prices: they are only on theatre.art.bg, which this permission doesn't cover.
- Shows for adults, and performances on other stages, whose place isn't stated.

## Stopping

Switch the source off: "Switch a source on or off" in `docs/deployment.md`. Do this at once if the theatre withdraws its permission.
