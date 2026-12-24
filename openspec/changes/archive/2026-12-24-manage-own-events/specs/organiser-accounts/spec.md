## MODIFIED Requirements

### Requirement: Organiser sees their own events
A signed-in organiser SHALL see the events that were sent from their address, also those sent without an account, newest date first, each with its state: waiting, published, cancelled, no longer published, refused with the reason, or over. An event whose change waits or was refused SHALL say so, with the reason. Withdrawn events SHALL NOT be shown. An event SHALL stay there for 30 days after its last date.

#### Scenario: States
- **GIVEN** three events sent from one address: one waits, one is published, one was refused with a reason
- **WHEN** the organiser opens their events
- **THEN** each has its state, the refused one its reason, and the published one a link to its page

#### Scenario: Taken off the site
- **GIVEN** an event that was published and that the owner then took off the site
- **WHEN** the organiser opens their events
- **THEN** it says that the event is no longer published, not that it waits

#### Scenario: Nothing sent yet
- **WHEN** an organiser without events opens the page
- **THEN** it says so and leads to the form

#### Scenario: Capitals
- **GIVEN** an event sent from `Ana@example.test`
- **WHEN** the organiser of `ana@example.test` opens their events
- **THEN** the event is there

#### Scenario: Change of an event
- **GIVEN** a published event with a change that was refused with a reason
- **WHEN** the organiser opens their events
- **THEN** the event is there once, as published, with the refused change and its reason
