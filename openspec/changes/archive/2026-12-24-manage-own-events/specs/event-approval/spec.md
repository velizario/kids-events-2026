## ADDED Requirements

### Requirement: Admin decides on a change
The admin SHALL be told about a change as about a sent event, and SHALL decide on it in the same way. The email and the page SHALL say that it is a change, which details differ, and lead to the version that is public. Approving SHALL replace the details and dates at the event's own address. Refusing SHALL leave the public version as it is.

#### Scenario: Approving a change
- **WHEN** the admin approves a change of the time
- **THEN** the event's page has the new time at the same address, and the event is in the list once

#### Scenario: Refusing a change
- **WHEN** the admin refuses a change with a reason
- **THEN** the page stays as it was, and the organiser gets the reason by email and sees it with their event

#### Scenario: Event was hidden meanwhile
- **WHEN** the admin approves a change of an event that they have hidden
- **THEN** the event gets the new details and stays hidden

#### Scenario: Change published by hand
- **WHEN** someone tries to make the change itself public in the database, or with the admin's page
- **THEN** it is refused, and the event isn't there twice
