# Spec Delta

## ADDED Requirements

### Requirement: Own events are easy to tell apart
The list of an organiser's own events SHALL show each event with a drawing of its kind, and an event that has a public page SHALL have the same drawing there. Each state SHALL be written in words, never shown by colour or a mark alone. Only the organiser who sent an event SHALL see it there.

#### Scenario: Kinds of event
- **WHEN** an organiser with a workshop and a concert opens their events
- **THEN** each has a drawing of its kind, and its state in words

#### Scenario: Somebody else
- **WHEN** a visitor who isn't signed in asks for the list, or another organiser opens theirs
- **THEN** they learn nothing about the event, its kind included

#### Scenario: Reload or Back
- **WHEN** an organiser reloads the list or comes back to it
- **THEN** it shows how the events stand now, and nothing is sent

### Requirement: Required field at sign-in is marked
At sign-in the required field SHALL have a star, which the page explains before the field, and screen readers SHALL hear that it is required.

#### Scenario: Opening sign-in
- **WHEN** a visitor opens sign-in, or gets to the step for the code
- **THEN** the page says what the star means, and the field has it and is announced as required

#### Scenario: Nothing typed
- **WHEN** a visitor asks for a code without an address
- **THEN** no code is sent, and the page explains it at the field, which has the focus
