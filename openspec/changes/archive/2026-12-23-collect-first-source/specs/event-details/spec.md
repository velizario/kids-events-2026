# Spec Delta

## ADDED Requirements

### Requirement: Page shows when the event was last checked
The page of a collected event SHALL show, in Bulgarian, the Sofia date on which it was last checked at its source. The page of any other event SHALL NOT claim a check.

#### Scenario: Collected event
- **WHEN** a visitor opens an event that was last checked on 23 December
- **THEN** the page says that it was last checked on 23 December

#### Scenario: Event that wasn't collected
- **WHEN** a visitor opens an event without a source
- **THEN** the page says nothing about a check
