# Spec Delta

## ADDED Requirements

### Requirement: Events of a source that is off aren't public
While a source is switched off, its events SHALL be treated as unpublished: not in the list, and their addresses and calendar files answer like those of an event that doesn't exist. Switching it on again SHALL bring them back at the same addresses.

#### Scenario: Switched off
- **WHEN** a visitor or a signed-in user opens the page of an event whose source was switched off
- **THEN** the answer has status 404 and says nothing about the event

#### Scenario: Switched on again
- **WHEN** the owner switches the source on again
- **THEN** the event's page works at its old address

#### Scenario: Other events
- **WHEN** a source is switched off
- **THEN** events of other sources and those that people sent stay public
