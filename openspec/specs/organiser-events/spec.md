# organiser-events Specification

## Purpose

Lets organisers keep their own published events right: cancel them at once, or send a change that the admin approves.

## Requirements

### Requirement: Organiser cancels an event at once
A signed-in organiser SHALL be able to cancel their own published event that isn't over, on a page that says what will happen. It SHALL take effect at once, without the admin. They SHALL be able to take it back, which shows the approved version again.

#### Scenario: Cancelling
- **WHEN** an organiser cancels a published event
- **THEN** it leaves the list at once, its page says that it is cancelled, and their events show it as cancelled

#### Scenario: Taking it back
- **WHEN** they take the cancelling back
- **THEN** the event is in the list again, with the details that were approved

#### Scenario: Hidden by the admin
- **WHEN** an organiser tries to cancel or bring back an event that the admin has hidden
- **THEN** nothing changes and it stays hidden

#### Scenario: Someone else
- **WHEN** a visitor, another organiser or the collection job tries it
- **THEN** they are refused and nothing changes

### Requirement: Organiser withdraws what waits
A signed-in organiser SHALL be able to withdraw their own event or change that waits for a decision. The admin SHALL then no longer be able to publish it, and it SHALL no longer be shown to the organiser. The same details MAY be sent again.

#### Scenario: Waiting event
- **WHEN** an organiser withdraws a waiting event and the admin then opens the link from the email
- **THEN** the page says that it was withdrawn, and it can't be published

#### Scenario: Sent again
- **WHEN** they send the same event again
- **THEN** it waits as a new one

#### Scenario: Limit stays
- **GIVEN** 20 events were sent within the last hour and one of them was withdrawn
- **WHEN** another one is sent
- **THEN** it isn't accepted yet

### Requirement: Organiser sends a change for approval
A signed-in organiser SHALL be able to change their own published event with the form for sending events, filled in with its details and coming dates. A change SHALL follow the same rules and limits as a sent event. Until the admin approves it, the approved version SHALL stay public. Only one change of an event SHALL wait at a time.

#### Scenario: New time
- **WHEN** an organiser changes the time, looks at the preview and sends it
- **THEN** their events say that a change waits, and the event's page still has the old time

#### Scenario: Second change
- **WHEN** a change waits and the organiser wants to send another
- **THEN** the page offers to withdraw the first one, and a direct request stores nothing, says why and keeps what was typed

#### Scenario: Event is over or hidden before the decision
- **WHEN** a change waits and its event ends or is hidden
- **THEN** the organiser still sees the change and can withdraw it

#### Scenario: Event is long over
- **WHEN** 30 days have passed since the last date of an event
- **THEN** its changes are deleted with the sender's address, whatever their own dates

#### Scenario: Cancelled meanwhile
- **WHEN** an organiser cancels an event whose change waits
- **THEN** the change is withdrawn

#### Scenario: Not possible
- **WHEN** someone asks to change an event that waits, was refused, is cancelled, hidden or over, or belongs to somebody else
- **THEN** nothing is stored

#### Scenario: Without scripts
- **WHEN** an organiser cancels or changes an event with scripts switched off
- **THEN** every step works
