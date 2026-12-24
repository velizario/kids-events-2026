## ADDED Requirements

### Requirement: Events from a blocked sender are refused at once
An event sent from a blocked address, with capitals or without, SHALL be stored as refused with a reason that names the block. The site SHALL answer the sender as for any other event, so that nobody can find out who is blocked. The admin SHALL get no email about it, and the address SHALL get the result by email, at most once a day.

#### Scenario: Blocked sender
- **WHEN** an event is sent from a blocked address
- **THEN** the answer is the usual one, the event is refused, the admin isn't told, and the address gets the reason by email

#### Scenario: Many events from a blocked address
- **WHEN** several events are sent from a blocked address within a day
- **THEN** all are refused, and the address gets one email

#### Scenario: Event sent just before the block
- **WHEN** an event is being sent while the admin blocks its sender
- **THEN** it is refused, whichever comes first
