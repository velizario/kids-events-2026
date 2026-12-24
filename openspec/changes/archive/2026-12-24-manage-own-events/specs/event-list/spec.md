## ADDED Requirements

### Requirement: Cancelled events aren't listed
A cancelled event SHALL NOT be in the list, in filtered lists or in the file for search engines. When its cancelling is taken back, it SHALL be listed again.

#### Scenario: Cancelled today
- **WHEN** an organiser cancels an event and a parent then opens the list
- **THEN** the event isn't there
