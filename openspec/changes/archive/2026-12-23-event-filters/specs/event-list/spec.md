# Spec Delta

## MODIFIED Requirements

### Requirement: Home page lists the next events
The home page SHALL list the published events that are still to come or still running, soonest first, starting from the moment of the visit. It SHALL have no end date and need no account. When a visitor has chosen filters, it SHALL list only the events that `event-search` allows.

#### Scenario: Events on different days
- **GIVEN** published events on Friday 25 December, Saturday 26 December and Wednesday 6 January
- **WHEN** a visitor without an account opens the home page on Thursday 24 December
- **THEN** all three are listed, in that order

#### Scenario: Unpublished event
- **GIVEN** an upcoming event that is not published
- **WHEN** a visitor opens the home page
- **THEN** that event is not listed

#### Scenario: No upcoming events
- **GIVEN** no published event is still to come or running
- **WHEN** a visitor opens the home page without filters
- **THEN** the page says that there are no upcoming events at the moment

### Requirement: Events are grouped by day and sorted by time
The list SHALL have one section for each day that has events, headed with the weekday and date in Bulgarian, plus the year when it is not the current one. Days follow Sofia time. Within a day, cards SHALL be sorted by the earliest time they show, and cards with the same time by title in Bulgarian alphabetical order. Events that may not match the chosen filters SHALL form a second list of this kind below the first.

#### Scenario: Order across days
- **GIVEN** events on Friday at 10:00, Thursday at 16:00 and Thursday at 10:30
- **WHEN** a visitor opens the home page on the Wednesday before
- **THEN** the order is Thursday 10:30, Thursday 16:00, Friday 10:00, under one heading per day

#### Scenario: Same start time
- **GIVEN** "Ябълка" and "Агънце" both on Friday at 11:00
- **WHEN** a visitor opens the home page before that day
- **THEN** "Агънце" comes before "Ябълка"

#### Scenario: Days follow Sofia time
- **GIVEN** an event starting on Saturday at 00:30 Sofia time, which is still Friday in UTC
- **WHEN** a visitor opens the home page before that day
- **THEN** the event is under Saturday, at 00:30

#### Scenario: Day when the clocks change
- **GIVEN** an event at 11:00 Sofia time on Sunday 28 March 2027, the day summer time starts
- **WHEN** a visitor opens the home page before that day
- **THEN** the event is under Sunday, at 11:00

#### Scenario: Next year
- **GIVEN** an event on 6 January 2027
- **WHEN** a visitor opens the home page in December 2026
- **THEN** its day heading includes the year 2027

#### Scenario: Same day in both lists
- **GIVEN** a match on Friday, and an event on the same Friday that may not match
- **WHEN** a visitor opens the filtered list
- **THEN** each is under a heading for Friday in its own list

### Requirement: One card per event and day
An event with several performances on one day SHALL appear as one card for that day, showing all the times still in the list, earliest first. With a filter on the time of day, only the times that fit it SHALL be in the list. An event on several days SHALL have a card on each.

#### Scenario: Several performances
- **GIVEN** an event on Friday at 11:00 and 16:00 and on Saturday at 11:00
- **WHEN** a visitor opens the home page before Friday
- **THEN** Friday has one card for it showing 11:00 and 16:00, and Saturday has one showing 11:00

#### Scenario: Filtered by time of day
- **GIVEN** an event on Friday at 11:00 and 16:00
- **WHEN** a visitor filters the list by the morning
- **THEN** its card shows 11:00 only
