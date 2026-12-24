# Spec Delta

## MODIFIED Requirements

### Requirement: Sent event waits for approval
A sent event SHALL be checked again and stored unpublished, with its performances and the sender's email, as one step that succeeds or fails as a whole. The sender SHALL then see that it was received and will be public only after approval. The page SHALL promise the result by email only when the site can send emails.

#### Scenario: Sent
- **WHEN** a visitor sends a valid event
- **THEN** they see the confirmation, and the event is neither in the list nor at an address of its own

#### Scenario: Result by email
- **WHEN** the site has its email settings and a visitor sends a valid event
- **THEN** the confirmation says that they will get the result by email

#### Scenario: Preview left open too long
- **GIVEN** a preview of an event whose only date has passed in the meantime
- **WHEN** the visitor sends it
- **THEN** it is not stored, and the form explains the date

#### Scenario: Reloading the confirmation
- **WHEN** the visitor reloads the confirmation page
- **THEN** nothing is sent again

### Requirement: Only visitors can send, and nobody can read who sent
Sending SHALL be the one thing a visitor can write. The sender's email and the time of sending SHALL NOT be readable through the public database interface by anyone, including signed-in users and the collection job, except by the site itself with its own secret key, for deciding and for emailing the result.

#### Scenario: Reading the senders
- **WHEN** a visitor, a signed-in user or the collection job tries to read, change or delete who sent an event
- **THEN** the request is refused

#### Scenario: Another role sends
- **WHEN** a signed-in user or the collection job tries to send an event through the public database interface
- **THEN** the request is refused

#### Scenario: Sending as published
- **WHEN** a visitor sends details that say the event is published or collected from a source
- **THEN** they are refused, and nothing is stored
