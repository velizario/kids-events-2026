# organiser-accounts Specification

## Purpose

Lets organisers sign in with their email address and see what became of the events they sent.

## Requirements

### Requirement: Organiser signs in with a code by email
An organiser SHALL sign in by typing their email address and the code that the site sends to it. There SHALL be no password. The first sign-in SHALL make the account. A code SHALL work once and for 15 minutes.

#### Scenario: First time
- **WHEN** someone without an account types their address, and then the code from the email
- **THEN** they are signed in and see their events

#### Scenario: Again later
- **WHEN** an organiser with an account does the same
- **THEN** they are signed in, and no second account is made

#### Scenario: Wrong code
- **WHEN** someone types a code that is wrong, used or too old
- **THEN** they aren't signed in, and the page says what to do and keeps the address

#### Scenario: Not an email address
- **WHEN** someone types something that isn't an email address
- **THEN** no code is sent, and the page says what is wrong

#### Scenario: Without scripts
- **WHEN** someone signs in with scripts switched off
- **THEN** every step works

### Requirement: Nobody learns who has an account
The site SHALL answer a request for a code in the same way whether the address has an account or not.

#### Scenario: Trying an address
- **WHEN** someone types an address with an account, and one without
- **THEN** both pages are the same

### Requirement: Too many tries are stopped
The site SHALL limit how often a code can be asked for and tried, and SHALL then say that one has to wait.

#### Scenario: Asking again at once
- **WHEN** someone asks for another code for the same address within a minute
- **THEN** no code is sent, and the page asks them to wait

#### Scenario: Sign-in service can't be reached
- **WHEN** a code can't be sent or checked because the service doesn't answer
- **THEN** the page says so and keeps what was typed, and the log has the cause without the address or the code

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

### Requirement: Nobody sees the events of others
Only an organiser who proved an address with a code SHALL see what was sent from it. Visitors, other organisers and the collection job SHALL NOT.

#### Scenario: Another organiser
- **WHEN** an organiser opens their events
- **THEN** no event from another address is there, also past the page

#### Scenario: Visitor
- **WHEN** someone who isn't signed in opens the page of an organiser's events
- **THEN** they are led to signing in, and the database refuses a direct request

#### Scenario: Foreign address with a password
- **GIVEN** someone made an account with a password for an address that isn't theirs
- **WHEN** they ask for the events of that address
- **THEN** they get none

### Requirement: Sending while signed in
A signed-in organiser SHALL send events with the account's address, without typing it. The form without an account SHALL stay.

#### Scenario: Signed in
- **WHEN** a signed-in organiser sends an event
- **THEN** the form shows which address is used, and the event appears in their events as waiting

#### Scenario: Another address in the request
- **WHEN** a signed-in organiser's request names another address
- **THEN** the account's address is used

#### Scenario: Session ended meanwhile
- **WHEN** the session ends between opening the form and sending
- **THEN** the event is sent with the address that the form showed

### Requirement: Session is protected
The session SHALL be out of reach for scripts, SHALL be sent only over an encrypted connection, and SHALL end when the organiser signs out or 30 days after their last visit. Pages about an account SHALL NOT be stored by browsers or on the way.

#### Scenario: Signing out
- **WHEN** an organiser signs out
- **THEN** the browser has no session any more, the old one doesn't work, and going back shows no events

#### Scenario: Another site
- **WHEN** another site makes the browser send a request to sign out or to delete the account
- **THEN** it is refused

### Requirement: Organiser can delete the account
An organiser SHALL be able to delete their account, after confirming once. The account and the address with each of its events SHALL be deleted at once, and also its events that aren't published. Published events SHALL stay.

#### Scenario: Deleting
- **GIVEN** an organiser with a published and a waiting event
- **WHEN** they delete the account and confirm
- **THEN** the account, the waiting event and the address are gone, they are signed out, and the published event's page still works

#### Scenario: Someone else
- **WHEN** a visitor, the collection job or someone who signed in with a password asks to delete an account
- **THEN** it is refused, and nothing is deleted

### Requirement: Unused accounts are deleted
Every day the site SHALL delete accounts that weren't used for 24 months, and addresses that weren't confirmed within a day, and records of signing in that are older than 30 days. Deleting an account in any way SHALL delete those records too. Events SHALL stay as they are.

#### Scenario: Long unused
- **GIVEN** an account last used 25 months ago and one used 23 months ago
- **WHEN** the daily deletion has run
- **THEN** only the first one is gone

#### Scenario: Never confirmed
- **GIVEN** an address typed two days ago whose code was never entered
- **WHEN** the daily deletion has run
- **THEN** the address is gone

### Requirement: Accounts are off until they are set up
Without its setting the site SHALL have no pages for accounts and no links to them, and everything else SHALL work as before.

#### Scenario: Not set up
- **WHEN** a visitor opens the address for signing in on such a site
- **THEN** they learn that the page doesn't exist, and the home page and the form don't mention accounts

### Requirement: Own events are easy to tell apart
The list of an organiser's own events SHALL show each event with a drawing of its kind, and an event that has a public page SHALL have the same drawing there. Each state SHALL be written in words, never shown by colour or a mark alone. Only the organiser who sent an event SHALL see it there.

#### Scenario: Kinds of event
- **WHEN** an organiser with a workshop and a concert opens their events
- **THEN** each has a drawing of its kind, and its state in words

#### Scenario: Somebody else
- **WHEN** a visitor who isn't signed in asks for the list, or another organiser opens theirs
- **THEN** they learn nothing about the event, its kind included

#### Scenario: Reload or Back
- **WHEN** an organiser reloads the list or comes back to it
- **THEN** it shows how the events stand now, and nothing is sent

### Requirement: Required field at sign-in is marked
At sign-in the required field SHALL have a star, which the page explains before the field, and screen readers SHALL hear that it is required.

#### Scenario: Opening sign-in
- **WHEN** a visitor opens sign-in, or gets to the step for the code
- **THEN** the page says what the star means, and the field has it and is announced as required

#### Scenario: Nothing typed
- **WHEN** a visitor asks for a code without an address
- **THEN** no code is sent, and the page explains it at the field, which has the focus
