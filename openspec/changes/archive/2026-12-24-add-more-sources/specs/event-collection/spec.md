# Spec Delta

## ADDED Requirements

### Requirement: Owner can switch a source off
Each source SHALL have a switch in the database that only the administrator can change. A new source SHALL be off. A source that is off SHALL NOT be asked for any page, SHALL NOT have a collection stored, and SHALL cause no reminders. Switching off SHALL delete nothing.

#### Scenario: Daily run of a source that is off
- **WHEN** the daily collection of a source that is off starts
- **THEN** it requests no page, says in its log that the source is off, and doesn't count as failed

#### Scenario: Switched off while it is read
- **GIVEN** a collection that has started
- **WHEN** the source is switched off before the collection is stored
- **THEN** nothing is stored and the collection is marked as failed

#### Scenario: No reminders
- **GIVEN** a source without a successful collection for days
- **WHEN** it is off
- **THEN** the owner gets no email about it and the daily check doesn't name it

#### Scenario: Switched on
- **WHEN** a source is switched on and isn't collected successfully within 36 hours
- **THEN** the owner is told as about any quiet source, also if it was never collected

#### Scenario: Someone else
- **WHEN** a visitor, a signed-in user or the collection job tries to change the switch
- **THEN** the request is refused

### Requirement: Sources don't depend on each other
Each source SHALL be collected on its own. A failure of one SHALL NOT keep another from being collected.

#### Scenario: One theatre's site is down
- **WHEN** the opera's site doesn't answer during the daily collection
- **THEN** the opera's collection is marked as failed and the puppet theatre's events are up to date

### Requirement: Children's performances of the opera
From the Sofia Opera and Ballet, the system SHALL take the performances in its calendar that it marks as for children, for the current month and the two after it, with title, date, time, hall, address and link, and the youngest age if the performance's page states it. It SHALL store no description, price or names.

#### Scenario: Stated age
- **WHEN** a performance's page says "Подходящо за деца над 3 годишна възраст"
- **THEN** the event is for ages from 3

#### Scenario: Not for children
- **WHEN** the calendar has a performance without the mark for children
- **THEN** it isn't stored

#### Scenario: On tour
- **WHEN** a performance's address isn't in Sofia
- **THEN** it is skipped and the log names it

### Requirement: Children's shows of Theatre Sofia
From Theatre "Sofia", the system SHALL take the shows in its children's repertoire, with the dates on each show's page in the current month and the two after it, title, stage, address and link, and the youngest age if the page states it. It SHALL store no description, price or names.

#### Scenario: Stated age
- **WHEN** a show's page says "за малки и големи деца (над 4 години)"
- **THEN** the event is for ages from 4

#### Scenario: Another stage
- **WHEN** a date is at a stage whose address we don't know
- **THEN** it is skipped and the log names it

#### Scenario: Date and weekday disagree
- **WHEN** a date doesn't fall on the weekday beside it
- **THEN** the collection fails and nothing changes

## MODIFIED Requirements

### Requirement: Events are collected every day
The system SHALL read the programme of each source that is on once a day, for the current month and the two after it, and publish what it finds without approval. Someone with write access to the repository SHALL be able to start a collection of one source by hand. Visitors SHALL NOT be able to start one.

#### Scenario: New performance
- **WHEN** the theatre's programme has a new performance for children in one of its two halls and a collection runs
- **THEN** a parent sees it in the list on that day and at that Sofia time

#### Scenario: Month without a programme
- **WHEN** a month's page has its usual headings but no performances
- **THEN** the collection succeeds and the other months are stored

#### Scenario: Visitor
- **WHEN** a visitor looks for a way to start a collection
- **THEN** the site offers no address for it

### Requirement: Sources need recorded permission
A source SHALL be collected only when the repository records that its terms and robots.txt were checked, when permission was given and what it allows. This SHALL hold also when the source is switched on. The record SHALL NOT contain personal details.

#### Scenario: Source without a record
- **WHEN** a collection is started for a source without a record
- **THEN** it fails before any page is requested

#### Scenario: Permission still open
- **GIVEN** a source whose record says that nobody has agreed yet
- **WHEN** it is switched on and a collection is started
- **THEN** it fails before any page is requested, and says that the permission is missing
