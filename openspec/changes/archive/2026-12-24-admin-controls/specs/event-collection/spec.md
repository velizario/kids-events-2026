## ADDED Requirements

### Requirement: Admin's page switches a source
The admin SHALL be able to switch each source on or off on the admin's page. A source without a recorded permission SHALL NOT be switched on there. The database SHALL hold the same permissions as the repository's records.

#### Scenario: Switching off
- **WHEN** the admin switches a source off
- **THEN** its events aren't public any more, and nothing is deleted

#### Scenario: No permission
- **WHEN** the admin's page is asked to switch on a source without permission
- **THEN** it stays off, and the page says why
