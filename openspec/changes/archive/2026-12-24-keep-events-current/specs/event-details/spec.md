# Spec Delta

## ADDED Requirements

### Requirement: Page warns about an event that wasn't checked for long
When a collected event with a remaining date was last checked at its source more than 3 days ago, its page SHALL warn, before the dates, that the event may have been changed or cancelled, name the Sofia day of the last check and advise to ask the organiser. The page SHALL stay at its address, also after the event left the list, and its other parts SHALL work as before.

#### Scenario: Not checked for four days
- **WHEN** a visitor opens an event with a coming date that was last checked four days ago
- **THEN** they read the warning before the dates, also with a screen reader and without scripts

#### Scenario: Not in the list any more
- **WHEN** a visitor opens a saved link to an event that was last checked 11 days ago
- **THEN** the page opens with status 200 and shows the warning

#### Scenario: Checked yesterday
- **WHEN** a visitor opens an event that was last checked yesterday
- **THEN** there is no warning

#### Scenario: Event is over
- **WHEN** a visitor opens a collected event without a remaining date
- **THEN** there is no warning, however long ago the check was

#### Scenario: Event that wasn't collected
- **WHEN** a visitor opens an event without a source
- **THEN** there is no warning
