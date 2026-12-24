# Spec Delta

## ADDED Requirements

### Requirement: Successful collections are remembered
The system SHALL store when a source was last collected successfully, also when nothing in its programme changed or the programme was empty. A failed or refused collection SHALL NOT count. Nobody SHALL be able to read or change this through the public database interface, except by a collection.

#### Scenario: Nothing new
- **WHEN** a collection succeeds without changing any event
- **THEN** the source counts as collected now

#### Scenario: Refused as suspicious
- **WHEN** a collection fails because it would remove more than half of the performances
- **THEN** the time of the last successful one stays

#### Scenario: Someone else looks
- **WHEN** a visitor or a signed-in user asks for the sources, or tries to change them
- **THEN** the request is refused

### Requirement: Owner learns that a source went quiet
When a source had no successful collection for more than 36 hours, whatever the reason, the owner SHALL be told in two ways that don't depend on each other: by one email from the site, if it has email settings, and by the daily check outside the site, which SHALL fail each day until the source is collected again or the owner ends the reminders because the source was stopped on purpose. When the source's events are left out of the list, the site SHALL send one more email. Both SHALL say which source it is, since when, and what to do.

#### Scenario: Scheduled collection never started
- **GIVEN** a source that was last collected two days ago, and no run since
- **WHEN** the site looks for due emails, any number of times
- **THEN** the admin gets one email that names the source and the time of the last collection

#### Scenario: Daily check
- **GIVEN** a source that was last collected two days ago
- **WHEN** the daily check runs
- **THEN** it fails and names the source

#### Scenario: Stopped on purpose
- **GIVEN** a quiet source
- **WHEN** the owner ends its reminders in the database
- **THEN** no further email is sent about it, and the daily check doesn't name it

#### Scenario: Events leave the list
- **WHEN** the last successful collection was more than 10 days ago
- **THEN** the admin gets one email saying that the source's events aren't in the list any more

#### Scenario: Quiet again
- **GIVEN** a source that was quiet, was collected again and is quiet once more
- **WHEN** 36 hours have passed since that collection
- **THEN** the admin gets a new email

#### Scenario: Works again before the email went out
- **GIVEN** an email about a quiet source that the email service hasn't accepted yet
- **WHEN** the source is collected successfully
- **THEN** that email isn't sent any more

#### Scenario: Email service is down
- **WHEN** the email service doesn't accept the email
- **THEN** it is tried again as `event-approval` describes for other emails

#### Scenario: Someone else asks
- **WHEN** someone without the site's key asks the database for these emails, or a visitor asks which sources are quiet
- **THEN** the request is refused
