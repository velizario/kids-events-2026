# event-reports Specification

## Purpose

Lets anyone say that a listing is wrong, so that families can rely on what the site shows, and lets the admin act on it.

## Requirements

### Requirement: Anyone can report a wrong listing
Each public event's page SHALL lead to a short form for reporting that something is wrong, without an account and also without scripts. The visitor SHALL choose what is wrong and MAY add a text of at most 500 characters. The form SHALL ask for no name or address and say not to write personal data. A site without email settings SHALL NOT offer the form.

#### Scenario: Wrong time
- **WHEN** a visitor chooses that the date or time is wrong, writes what is right and sends it
- **THEN** the report is stored and the page thanks them and leads back to the event

#### Scenario: Nothing chosen
- **WHEN** the form is sent without a choice, or with a text that is too long
- **THEN** nothing is stored, the page says what to correct and keeps what was typed

#### Scenario: Event isn't public
- **WHEN** someone opens or sends the form for an event that isn't public or doesn't exist
- **THEN** they get the page for an event that doesn't exist, and nothing is stored

#### Scenario: Database can't be reached
- **WHEN** a report can't be stored
- **THEN** the page says so and keeps what was typed

### Requirement: Reports can't flood the admin
The site SHALL accept at most 20 reports in an hour, and at most 3 open ones for one event. More reports for the same event SHALL be answered like any other and not stored. Beyond the hourly limit the page SHALL ask to try later.

#### Scenario: Fourth report
- **WHEN** an event has three open reports and another is sent
- **THEN** the visitor is thanked, and the admin gets no further email

#### Scenario: Too many in an hour
- **WHEN** 20 reports came within the last hour
- **THEN** the next one isn't stored and the page asks to try again later, also if the admin has closed some of them

### Requirement: Admin hears about a report
The site SHALL send the admin one email for each stored report, with what is wrong, the text and the addresses of the event and of its source or organiser. An email that can't be sent SHALL be tried again. A report SHALL NOT hide or change the event.

#### Scenario: New report
- **WHEN** a report is stored
- **THEN** the admin gets an email about it, and the event stays as it is

#### Scenario: Stuck email
- **WHEN** an email about a report has waited for more than 6 hours
- **THEN** the daily check outside the site fails and counts it

#### Scenario: Email service fails
- **WHEN** the email service doesn't accept the email
- **THEN** it is tried again later, and the report isn't lost

### Requirement: Admin closes reports
The admin's page SHALL show the open reports, the oldest first, each with a way to its event and a button to close it. Closing SHALL delete the report. Nobody else SHALL be able to read or close reports. Reports that nobody closes SHALL be deleted after 90 days.

#### Scenario: Closing
- **WHEN** the admin closes a report
- **THEN** it is deleted and no longer shown

#### Scenario: Someone else
- **WHEN** a visitor or an organiser who isn't the admin tries to read or close reports
- **THEN** they are refused

#### Scenario: Old report
- **WHEN** a report is older than 90 days
- **THEN** it is deleted by itself

### Requirement: Reasons for a report are all in view
The form for a report SHALL show all reasons at once, and one tap or key SHALL choose one. None SHALL be chosen beforehand. The choice SHALL be marked with a star that the form explains, and screen readers SHALL hear that it is required.

#### Scenario: Choosing a reason
- **WHEN** a visitor opens the form and chooses a reason, with or without scripts
- **THEN** only that one is chosen, and the report is stored with it

#### Scenario: No reason chosen
- **WHEN** the form is sent without a reason
- **THEN** the page explains it at the reasons, the focus is there, and the text is kept

#### Scenario: Back, reload or a lost connection
- **WHEN** a visitor leaves the form before sending it and opens it anew, or reloads the page after sending
- **THEN** nothing is stored by that
