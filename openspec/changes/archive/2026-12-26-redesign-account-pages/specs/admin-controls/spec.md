# Spec Delta

## ADDED Requirements

### Requirement: Overview says how much waits
The admin's page SHALL show beside the headings how many events and changes wait for a decision, and how many reports are open. Without any it SHALL show no number and say that nothing waits. Only the admin SHALL see it.

#### Scenario: Something waits
- **WHEN** the admin opens the page while two events wait and one report is open
- **THEN** the headings say 2 and 1

#### Scenario: Nothing waits
- **WHEN** the admin opens the page while nothing waits
- **THEN** no heading has a number, and the page says that there is nothing

#### Scenario: Report closed
- **WHEN** the admin closes a report, or reloads the page after it
- **THEN** the number is that of the reports still open

#### Scenario: Another organiser
- **WHEN** an organiser who isn't the admin opens the page
- **THEN** they get "not found" and no number
