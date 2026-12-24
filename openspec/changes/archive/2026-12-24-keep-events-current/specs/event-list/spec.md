# Spec Delta

## MODIFIED Requirements

### Requirement: Home page lists the next events
The home page SHALL list the published events that are still to come or still running, soonest first, starting from the moment of the visit, except collected events that are out of date. It SHALL have no end date and need no account. When a visitor has chosen filters, it SHALL list only the events that `event-search` allows.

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

## ADDED Requirements

### Requirement: Collected events that weren't checked for long are marked, then left out
The card of a collected event whose last check at its source was more than 3 days ago SHALL say in words since which Sofia day it wasn't checked. When the last check was more than 10 days ago, the event is out of date and SHALL NOT be in the list, with or without filters. This SHALL NOT depend on any scheduled job. Events without a source SHALL NOT be marked or left out for this reason.

#### Scenario: Checked yesterday
- **WHEN** an event was last checked yesterday
- **THEN** its card says nothing about a check

#### Scenario: Not checked for four days
- **GIVEN** an event that was last checked on 19 December
- **WHEN** a visitor opens the home page on 23 December, after the hour of that check
- **THEN** the event is in its usual place, and its card says that it wasn't checked since 19 December

#### Scenario: Not checked for eleven days
- **WHEN** an event was last checked 11 days ago
- **THEN** it isn't in the list, nor in a filtered one

#### Scenario: Source works again
- **GIVEN** events that left the list because their source was quiet
- **WHEN** a collection succeeds and finds them
- **THEN** they are in the list again, without a mark

#### Scenario: Event that wasn't collected
- **WHEN** an event that a person sent was published a month ago and is still to come
- **THEN** it is in the list without a mark
