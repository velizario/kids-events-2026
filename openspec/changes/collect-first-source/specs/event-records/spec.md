# Spec Delta

## ADDED Requirements

### Requirement: Collected events hold their source
The system SHALL store, for a collected event, which source it comes from, its identity at that source and when it was last checked. The database SHALL refuse an event that has only some of the three, and a second event with the same source and identity.

#### Scenario: Collected event
- **WHEN** an event is stored by a collection
- **THEN** it has a source, an identity there and the time of the check

#### Scenario: Event typed in by hand
- **WHEN** an event is stored without any of the three
- **THEN** it is accepted

#### Scenario: Incomplete origin
- **WHEN** an event is stored with a source but without an identity or a time of checking
- **THEN** it is refused

### Requirement: Collection can write only collected events
The collection job SHALL be able to store a collection as one step that succeeds or fails as a whole. It SHALL NOT be able to read, add, change or delete events in any other way. Visitors and signed-in users SHALL NOT be able to store a collection.

#### Scenario: Collection job
- **WHEN** the job stores a valid collection
- **THEN** its events and performances are stored

#### Scenario: One invalid event
- **WHEN** one event of a collection breaks a rule for records
- **THEN** nothing of that collection is stored

#### Scenario: Visitor or signed-in user
- **WHEN** a visitor or a signed-in user tries to store a collection
- **THEN** the request is refused and nothing changes

#### Scenario: Job goes beyond its task
- **WHEN** the job's key is used to change an event directly
- **THEN** the request is refused

## MODIFIED Requirements

### Requirement: The public can't change events
Visitors and signed-in users SHALL NOT be able to add, change or delete events or performances through the public database interface. Only the database administrator can, and the collection job for the events it collects.

#### Scenario: Visitor tries to change events
- **WHEN** a visitor tries to add, change or delete an event or a performance
- **THEN** the request is refused and the stored records stay the same

#### Scenario: Signed-in user tries to change events
- **WHEN** a signed-in user tries to add, change or delete an event or a performance
- **THEN** the request is refused and the stored records stay the same
