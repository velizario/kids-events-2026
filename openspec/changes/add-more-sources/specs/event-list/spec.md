# Spec Delta

## ADDED Requirements

### Requirement: The same event is listed once
When two events from different origins have the same title, start at the same moment and are at the same address, the list SHALL show that performance once. An origin is a source, or the form. Capitals, punctuation and spaces SHALL NOT make a difference. If an address isn't stated, the same venue counts instead. A collected event SHALL be preferred to a sent one, and otherwise the one that came first. When it isn't certain that two events are the same, both SHALL be shown.

#### Scenario: Two sources
- **GIVEN** two sources that both have „Лешникотрошачката“ on Sunday at 11:00 at the same address
- **WHEN** a parent opens the list
- **THEN** Sunday has one card for it

#### Scenario: Sent and collected
- **GIVEN** a published event that somebody sent, which a source also has
- **WHEN** a parent opens the list
- **THEN** only the collected one is there

#### Scenario: Another place
- **GIVEN** two shows with the same title at the same time at different addresses
- **WHEN** a parent opens the list
- **THEN** both are there

#### Scenario: More dates in one of them
- **GIVEN** an event that a source has on Saturday and Sunday, and a sender only on Sunday and Monday
- **WHEN** a parent opens the list
- **THEN** there is one card on each of the three days

#### Scenario: The preferred one isn't shown
- **GIVEN** a repeated event whose preferred version is hidden, from a source that is off, or wasn't checked for more than 10 days
- **WHEN** a parent opens the list
- **THEN** the other version is there

#### Scenario: Address of the other version
- **WHEN** a visitor opens the address of the version that isn't listed
- **THEN** its page works as before
