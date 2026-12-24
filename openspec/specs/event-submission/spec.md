# event-submission Specification

## Purpose

Lets anyone without an account send a children's event for approval through one simple form, while keeping spam, invalid details and the sender's email away from the public.

## Requirements

### Requirement: Anyone can open the form
The site SHALL have one form for sending an event, open to every visitor without an account and linked from the home page. It SHALL say that events become public only after approval, and link to the privacy notice next to the field for the sender's email.

#### Scenario: From the home page
- **WHEN** a visitor follows the link on the home page
- **THEN** the empty form opens, with a link to the privacy notice

### Requirement: Form asks for what a parent needs
The form SHALL require a title, category, description, at least one date with a start time, place, address, youngest age, organiser's public name and the sender's email. It SHALL offer end times, one of Sofia's 24 districts, an oldest age, a price and the organiser's link as optional. It SHALL ask not to include personal data about children.

#### Scenario: Only what is required
- **WHEN** a visitor sends an event with only the required details
- **THEN** it is accepted, and the others are stored as not known

#### Scenario: Something required is missing
- **WHEN** a visitor leaves out any one of the required details
- **THEN** the event is not accepted, and the form names that detail

### Requirement: Mistakes are explained and nothing is lost
When details are missing or invalid, the answer SHALL have status 422 and show the form with everything the visitor typed. Each mistake SHALL be explained in Bulgarian beside its field and listed above the form with a link to the field. Screen readers SHALL hear that there are mistakes.

#### Scenario: Two mistakes
- **WHEN** a visitor asks for the preview without a title and with an invalid email
- **THEN** both are explained, and all other fields keep their values

#### Scenario: Text that is too long
- **WHEN** a title has more than 120 characters, a description more than 2000, a place or organiser more than 120, an address more than 200, a link more than 500 or an email more than 254
- **THEN** it is refused and the form names the limit

#### Scenario: Unsafe link
- **WHEN** the organiser's link is `javascript:alert(1)` or `www.example.org`
- **THEN** it is refused

#### Scenario: Ages the wrong way round
- **WHEN** the oldest age is below the youngest
- **THEN** it is refused

#### Scenario: Value that the form doesn't offer
- **WHEN** a request has an unknown category or district, or an age outside the form's choices
- **THEN** it is refused, and nothing is stored

#### Scenario: Far too much data
- **WHEN** a request is larger than 64 kB
- **THEN** the answer has status 413 and nothing is stored

### Requirement: An event can have up to ten dates
The form SHALL take 1 to 10 dates, each with a start time and an optional end time, all in Sofia time. A start SHALL be later than now and at most one year ahead. An end SHALL be later on the same day. Empty rows SHALL be ignored.

#### Scenario: Several dates
- **WHEN** a visitor adds rows and enters three dates
- **THEN** the event is stored once, with three performances

#### Scenario: Ten dates
- **GIVEN** a form with ten rows
- **WHEN** the visitor looks for a way to add another
- **THEN** there is none, and a request with eleven dates is refused

#### Scenario: Invalid date
- **WHEN** a row has a date without a start, a start that has passed or is more than a year ahead, an end that isn't after the start, a date that doesn't exist, or the same start as another row
- **THEN** it is refused, and the message is beside that row

#### Scenario: Time that the clocks skip
- **WHEN** a start is 03:30 on Sunday 28 March 2027, which doesn't exist in Sofia
- **THEN** it is refused

#### Scenario: Summer time
- **WHEN** an event is sent for 11:00 on a day in January and a day in July
- **THEN** both are stored as 11:00 in Sofia

### Requirement: Price is never guessed
The sender SHALL be able to say that the event is free, give one price, give a lowest and a highest price, or give none. Prices SHALL be in euro, with a comma or a point.

#### Scenario: One price
- **WHEN** the sender enters only the price 7,50
- **THEN** the preview shows "7,50 €"

#### Scenario: Range
- **WHEN** the sender enters 8 and 12
- **THEN** the preview shows "8–12 €"

#### Scenario: Free
- **WHEN** the sender chooses free and enters no price
- **THEN** the preview shows "Безплатно"

#### Scenario: No price
- **WHEN** the sender says nothing about the price
- **THEN** the preview shows "Цена: не е посочена"

#### Scenario: Contradiction
- **WHEN** the sender chooses free and enters a price, or enters a highest price below the lowest or without one
- **THEN** it is refused

### Requirement: Sender sees a preview first
Valid details SHALL first be shown as the event's page will show them, with the sender's email apart from it and marked as not public. From there the sender SHALL be able to send the event or go back to the form with everything still filled in. Nothing SHALL be stored before sending.

#### Scenario: Preview
- **WHEN** a visitor asks for the preview of valid details
- **THEN** they see the event as parents would, and the database is not asked

#### Scenario: Changing something
- **WHEN** the visitor goes back from the preview
- **THEN** the form has everything they entered

#### Scenario: Page code in a text
- **WHEN** a description contains `<script>`
- **THEN** the preview shows it as text and nothing runs

### Requirement: Sent event waits for approval
A sent event SHALL be checked again and stored unpublished, with its performances and the sender's email, as one step that succeeds or fails as a whole. The sender SHALL then see that it was received and will be public only after approval. The page SHALL promise the result by email only when the site can send emails.

#### Scenario: Sent
- **WHEN** a visitor sends a valid event
- **THEN** they see the confirmation, and the event is neither in the list nor at an address of its own

#### Scenario: Result by email
- **WHEN** the site has its email settings and a visitor sends a valid event
- **THEN** the confirmation says that they will get the result by email

#### Scenario: Preview left open too long
- **GIVEN** a preview of an event whose only date has passed in the meantime
- **WHEN** the visitor sends it
- **THEN** it is not stored, and the form explains the date

#### Scenario: Reloading the confirmation
- **WHEN** the visitor reloads the confirmation page
- **THEN** nothing is sent again

### Requirement: Sending twice stores once
When the same details with the same email are sent again, the site SHALL store nothing new and show the same confirmation.

#### Scenario: Sent twice
- **WHEN** a visitor taps the button twice, or sends again after an answer got lost
- **THEN** one event is stored, and the visitor sees the confirmation

#### Scenario: Changed and sent again
- **WHEN** a visitor changes a detail and sends the event again
- **THEN** it is stored as another event

### Requirement: Spam is limited
The form SHALL have a field that people don't see and screen readers skip. An event that has it filled in SHALL NOT be stored. The site SHALL accept at most 20 new events within an hour, from all senders together.

#### Scenario: Hidden field filled in
- **WHEN** an event is sent with the hidden field filled in
- **THEN** nothing is stored, and the form asks to try again with everything else still filled in

#### Scenario: Too many events
- **GIVEN** 20 events were sent within the last hour
- **WHEN** a visitor sends another
- **THEN** the answer has status 429, asks to try again in an hour and keeps everything filled in

#### Scenario: Past the form
- **WHEN** someone sends events straight to the public database interface
- **THEN** the same limit and the same rules for details hold

### Requirement: Only visitors can send, and nobody can read who sent
Sending SHALL be the one thing a visitor can write. The sender's email and the time of sending SHALL NOT be readable through the public database interface by anyone, including signed-in users and the collection job, except by the site itself with its own secret key. An organiser who proved an address SHALL see only the events sent from it.

#### Scenario: Reading the senders
- **WHEN** a visitor, a signed-in user or the collection job tries to read, change or delete who sent an event
- **THEN** the request is refused

#### Scenario: Another role sends
- **WHEN** a signed-in user or the collection job tries to send an event through the public database interface
- **THEN** the request is refused

#### Scenario: Sending as published
- **WHEN** a visitor sends details that say the event is published or collected from a source
- **THEN** they are refused, and nothing is stored

#### Scenario: Organiser with an account
- **WHEN** an organiser asks the public database interface for senders, times of sending or events of others
- **THEN** they get none of them

### Requirement: The sender's email is deleted
The site SHALL delete the sender's email 30 days after the end of the event's last date, by itself and every day. An event that is unpublished at that moment SHALL be deleted with it. A published event SHALL stay. Deleting a sent event SHALL delete the sender's email at once.

#### Scenario: Published event
- **GIVEN** a published event whose last date ended 31 days ago
- **WHEN** the daily deletion has run
- **THEN** the sender's email is gone and the event's page still works

#### Scenario: Event that was never approved
- **GIVEN** an unpublished sent event whose last date ended 31 days ago
- **WHEN** the daily deletion has run
- **THEN** the event, its performances and the sender's email are gone

#### Scenario: Not yet
- **GIVEN** a sent event with one date 40 days ago and one 29 days ago
- **WHEN** the daily deletion has run
- **THEN** nothing of it is deleted

#### Scenario: Events that nobody sent
- **WHEN** the daily deletion has run
- **THEN** collected events and events typed in by hand are unchanged, published or not

#### Scenario: Rejected event
- **WHEN** the administrator deletes a sent event
- **THEN** the sender's email is deleted with it

### Requirement: Failure to send is visible
When an event can't be stored, or storing takes longer than 3 seconds, the answer SHALL have status 503 and show the form with everything filled in and a message to try again. It SHALL NOT say that the event was received. The failure SHALL be logged with its cause and a request ID. Logs SHALL NOT hold anything the sender typed.

#### Scenario: Database can't be reached
- **WHEN** a visitor sends an event while the database can't be reached
- **THEN** the answer has status 503, and nothing typed is lost

#### Scenario: Log entry
- **WHEN** storing an event fails, or the database refuses its details
- **THEN** the log entry holds the cause and the request ID, and neither the email nor any other detail

### Requirement: Form works for everyone
The form, adding dates, the preview and sending SHALL work without scripts and with a keyboard. Each field SHALL have a name that screen readers read, and say whether it is required. Everything SHALL fit a screen 320 pixels wide.

#### Scenario: Without scripts
- **WHEN** a visitor without scripts adds a date, asks for the preview, goes back, and sends the event
- **THEN** each step works as with scripts

#### Scenario: Narrow phone
- **WHEN** the form with ten dates and all mistakes, or the preview, is shown on a screen 320 pixels wide
- **THEN** nothing scrolls sideways

#### Scenario: Leaving the page
- **WHEN** a visitor leaves the form and opens it again later
- **THEN** it is empty, because the site stores nothing that wasn't sent

### Requirement: Events from a blocked sender are refused at once
An event sent from a blocked address, with capitals or without, SHALL be stored as refused with a reason that names the block. The site SHALL answer the sender as for any other event, so that nobody can find out who is blocked. The admin SHALL get no email about it, and the address SHALL get the result by email, at most once a day.

#### Scenario: Blocked sender
- **WHEN** an event is sent from a blocked address
- **THEN** the answer is the usual one, the event is refused, the admin isn't told, and the address gets the reason by email

#### Scenario: Many events from a blocked address
- **WHEN** several events are sent from a blocked address within a day
- **THEN** all are refused, and the address gets one email

#### Scenario: Event sent just before the block
- **WHEN** an event is being sent while the admin blocks its sender
- **THEN** it is refused, whichever comes first
