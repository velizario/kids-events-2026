## MODIFIED Requirements

### Requirement: Only visitors can send, and nobody can read who sent
Sending SHALL be the one thing a visitor can write. The sender's email and the time of sending SHALL NOT be readable through the public database interface by anyone, including signed-in users and the collection job, except by the site itself with its own secret key. An organiser who proved an address SHALL see only the events sent from it.

#### Scenario: Reading the senders
- **WHEN** a visitor, a signed-in user or the collection job tries to read, change or delete who sent an event
- **THEN** the request is refused

#### Scenario: Another role sends
- **WHEN** a signed-in user or the collection job tries to send an event through the public database interface
- **THEN** the request is refused

#### Scenario: Sending as published
- **WHEN** a visitor sends details that say the event is published or collected from a source
- **THEN** they are refused, and nothing is stored

#### Scenario: Organiser with an account
- **WHEN** an organiser asks the public database interface for senders, times of sending or events of others
- **THEN** they get none of them
