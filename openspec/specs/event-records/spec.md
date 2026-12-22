# event-records Specification

## Purpose

Defines what the site stores about children's events and their dated performances, and who can read or change those records.

## Requirements

### Requirement: Events and performances are stored separately
The system SHALL store each event once, with a title, a category and, when known, the area, age range and price in euro. It SHALL store each performance with its event, start and, when known, end. A performance MAY be on any day of the week.

#### Scenario: Event with several performances
- **WHEN** an event with performances on Saturday, Sunday and Wednesday is stored
- **THEN** there is one event record with three performance records

#### Scenario: Details not known
- **WHEN** an event is stored without ages, area, price or an end time
- **THEN** it is accepted, and those details stay empty

#### Scenario: Deleted event
- **WHEN** an event is deleted
- **THEN** its performances are deleted too

### Requirement: Invalid records are refused
The database SHALL refuse a record that can't be true or that repeats another, whoever sends it.

#### Scenario: Invalid event
- **WHEN** an event is stored with a blank title, an unknown category, a blank area, a negative age or price, a youngest age above the oldest, a lowest price above the highest, or a highest price without a lowest
- **THEN** it is refused

#### Scenario: Invalid performance
- **WHEN** a performance is stored that has an infinite start, ends at or before its start, or lasts more than 24 hours
- **THEN** it is refused

#### Scenario: Repeated performance
- **WHEN** a second performance is stored for the same event and start time
- **THEN** it is refused

### Requirement: Events are unpublished by default
A new event SHALL be unpublished unless it is explicitly stored as published.

#### Scenario: New event
- **WHEN** an event is stored without saying whether it is published
- **THEN** it is unpublished

### Requirement: Only published events can be read
Visitors and signed-in users SHALL be able to read published events and their performances through the public database interface. They SHALL NOT be able to read unpublished events or their performances.

#### Scenario: Published event
- **WHEN** a visitor or a signed-in user reads the events and performances
- **THEN** the published event and its performances are returned

#### Scenario: Unpublished event
- **WHEN** a visitor or a signed-in user reads the events and performances, or asks for an unpublished event by its ID
- **THEN** neither the unpublished event nor its performances are returned

### Requirement: The public can't change events
Visitors and signed-in users SHALL NOT be able to add, change or delete events or performances through the public database interface. Only the database administrator can.

#### Scenario: Visitor tries to change events
- **WHEN** a visitor tries to add, change or delete an event or a performance
- **THEN** the request is refused and the stored records stay the same

#### Scenario: Signed-in user tries to change events
- **WHEN** a signed-in user tries to add, change or delete an event or a performance
- **THEN** the request is refused and the stored records stay the same

### Requirement: Events hold what a parent needs to go there
The system SHALL store, when known, an event's description, place, address, organiser's public name and organiser's link. Each MAY be missing without the others. They SHALL be readable and changeable by the same people as the rest of the event.

#### Scenario: Complete event
- **WHEN** a published event is stored with all five details
- **THEN** a visitor and a signed-in user can read them

#### Scenario: Existing events
- **WHEN** the new details are introduced
- **THEN** events that are already stored stay as they are, with the new details empty

#### Scenario: Unpublished event
- **WHEN** a visitor or a signed-in user asks for the details of an unpublished event
- **THEN** nothing is returned

#### Scenario: Visitor or signed-in user tries to change the details
- **WHEN** a visitor or a signed-in user tries to change one of the five details
- **THEN** the request is refused and the stored event stays the same

### Requirement: Invalid details are refused
The database SHALL refuse a description, place, address or organiser that is blank, and an organiser's link that is not a web address starting with `http://` or `https://`, whoever sends it.

#### Scenario: Blank detail
- **WHEN** an event is stored with a description, place, address or organiser that is empty or only spaces
- **THEN** it is refused

#### Scenario: Unsafe or broken link
- **WHEN** an event is stored with the organiser's link `javascript:alert(1)`, `www.example.org`, an empty text, or a web address with a space in it
- **THEN** it is refused
