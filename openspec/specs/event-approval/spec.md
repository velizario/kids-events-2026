# event-approval Specification

## Purpose

Lets the admin decide by email which sent events become public, tells the sender the result, and makes sure that no email is lost unnoticed.

## Requirements

### Requirement: Admin is told about each sent event
When an event is stored for approval, the site SHALL email the admin its details and one link for deciding. The email SHALL NOT hold the sender's email address. A repeated sending SHALL NOT cause another email. Storing the event SHALL NOT depend on the email.

#### Scenario: New event
- **WHEN** a visitor sends an event
- **THEN** the admin gets one email with its title, dates in Sofia time, place, ages, price, organiser and description, and a link

#### Scenario: Sent twice
- **WHEN** the same event is sent again
- **THEN** no second email is sent

#### Scenario: Page code in a text
- **WHEN** a title contains `<b>` or a line break
- **THEN** the email shows it as text, and its subject stays one line

#### Scenario: Email service is down
- **WHEN** the email can't be sent
- **THEN** the sender still sees that the event was received

### Requirement: Only the link opens an event for decision
The page for deciding SHALL open only with the complete link from the email. Every link SHALL work for one event only. A wrong or missing part SHALL give the same page as an event that doesn't exist. The page SHALL NOT be kept by browsers.

#### Scenario: Link from the email
- **WHEN** the admin opens the link
- **THEN** they see the event as its page will look, the sender's email marked as not public, and the two choices

#### Scenario: Someone without the link
- **WHEN** a visitor opens the page with a missing or changed code, or with the code of another event
- **THEN** the answer has status 404 and shows nothing of the event

#### Scenario: Past the page
- **WHEN** a visitor, a signed-in user or the collection job calls the database's functions for deciding without the site's key
- **THEN** the request is refused, and nothing is read or changed

#### Scenario: Deleted event
- **WHEN** the admin opens the link of an event that was deleted
- **THEN** the answer has status 404

### Requirement: Opening the link changes nothing
Only pressing a button on the page SHALL decide. The page SHALL work without scripts and with a keyboard, and fit a screen 320 pixels wide.

#### Scenario: Mail program opens the link
- **WHEN** a program requests the link any number of times
- **THEN** the event stays undecided

#### Scenario: Leaving halfway
- **WHEN** the admin opens the page and closes it, or reloads it, without choosing
- **THEN** the event stays undecided, and the link works again later

### Requirement: Admin publishes or refuses
Publishing SHALL make the event public at once. Refusing SHALL keep it unpublished, with an optional reason of at most 500 characters. The first decision SHALL stand. After it the page SHALL say what was decided and offer no choice.

#### Scenario: Published
- **WHEN** the admin publishes an event
- **THEN** it is in the list and at its own address, and the page links to it

#### Scenario: Refused
- **WHEN** the admin refuses an event with a reason
- **THEN** it stays unpublished, and the reason is kept for the email to the sender

#### Scenario: Reason too long
- **WHEN** the reason has more than 500 characters
- **THEN** the answer has status 422, nothing is decided and the text stays in its field

#### Scenario: Pressed twice
- **WHEN** the admin presses the same button twice, or goes back and chooses the other one
- **THEN** the first decision stands, the page names it, and the sender gets one email

#### Scenario: Event is over
- **WHEN** all dates of the event have passed
- **THEN** the page says so and offers only refusing, and a request to publish is refused

#### Scenario: Database can't be reached
- **WHEN** a decision can't be stored within 3 seconds
- **THEN** the answer has status 503, the page asks to try again and keeps the reason

#### Scenario: Lost connection
- **WHEN** the answer to a decision gets lost and the admin opens the link again
- **THEN** the page shows whether a decision was stored

### Requirement: Sender hears the result
After a decision the site SHALL email the sender once. The email SHALL name the event. For a published event it SHALL link to its page; for a refused one it SHALL give the reason, if there is one. It SHALL say why the person gets it and where to write.

#### Scenario: Published
- **WHEN** an event was published through the page
- **THEN** its sender gets an email with a link to the event's page

#### Scenario: Refused without a reason
- **WHEN** an event was refused without a reason
- **THEN** the email says that it wasn't accepted, without inventing a reason

#### Scenario: Sender's email already deleted
- **WHEN** the sender's email was deleted before the result could be sent
- **THEN** nothing is sent to anyone

### Requirement: Emails are tried again until they are accepted
An email that the email service doesn't accept SHALL stay stored and be tried again by itself, after growing pauses of at most a day, for as long as the event waits in the database. The service SHALL be told when a try repeats an earlier one, so that it can drop doubles.

#### Scenario: Service comes back
- **GIVEN** an email that failed because the service didn't answer
- **WHEN** the service works again and the pause is over
- **THEN** the email is sent without anyone doing anything

#### Scenario: Two runs at once
- **WHEN** two runs look for waiting emails at the same moment
- **THEN** each email is taken by only one of them

#### Scenario: Limit of the service
- **WHEN** the service refuses more emails for today
- **THEN** the rest stay stored and are tried again later

#### Scenario: Log entry
- **WHEN** an email fails
- **THEN** the log holds the kind of email, the status and a run ID, and no address, name or text

### Requirement: Owner learns that emails are stuck
While the site has email settings, a daily check outside the site SHALL fail when an email has waited for more than 6 hours, so that the owner is told by another way than the site's own email. While it has none, the check SHALL fail instead when an event has waited for a decision for more than 6 hours. It SHALL NOT show whom an email is for.

#### Scenario: Stuck email
- **GIVEN** an email that waits since yesterday
- **WHEN** the daily check runs
- **THEN** it fails and says how many wait

#### Scenario: All sent
- **GIVEN** a site with email settings
- **WHEN** no email waits for more than 6 hours
- **THEN** the check passes

#### Scenario: Wrong settings from the start
- **GIVEN** a site with email settings that has never sent an email, because the service refuses its key
- **WHEN** an email has waited for more than 6 hours
- **THEN** the check fails because of the email

#### Scenario: Settings were removed
- **GIVEN** a site that sent emails before its settings were removed
- **WHEN** an event has waited for a decision for more than 6 hours, also one that was already emailed
- **THEN** the check fails because of the event, and doesn't count emails

#### Scenario: Someone else asks
- **WHEN** a visitor or a signed-in user asks the database how many emails wait
- **THEN** the request is refused

### Requirement: Site works without email settings
Without complete email settings the site SHALL accept events as before and send nothing. Events already waiting SHALL be emailed after the settings are there.

#### Scenario: No settings
- **WHEN** a visitor sends an event on a site without email settings
- **THEN** it is stored, and the confirmation promises no email

#### Scenario: Settings are added
- **WHEN** the settings are added later
- **THEN** the admin gets the emails for all events that still wait for a decision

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
