# admin-controls Specification

## Purpose

What the admin can do on the site beyond deciding on sent events: hide any event, block a sender and switch a source off.

## Requirements

### Requirement: Only the admin opens the admin's pages
The admin SHALL be whoever signed in with a code sent to the address in the site's email settings. The database SHALL check this for each step. For any other signed-in person the pages SHALL look as if they didn't exist. A visitor SHALL be led to signing in and from there back. The pages SHALL exist only while organisers can sign in.

#### Scenario: Admin
- **WHEN** the admin signs in with the code from their email
- **THEN** they can open the admin's pages, and my events has a link to them

#### Scenario: Another organiser
- **WHEN** an organiser with another address opens an admin's page or sends a step to it
- **THEN** they get "not found" and nothing changes

#### Scenario: Asking the database directly
- **WHEN** a visitor, another organiser, the collection job, or someone with a password account for the admin's address calls the admin's functions
- **THEN** each call is refused and nothing changes

#### Scenario: Visitor with a link
- **WHEN** the admin opens the link to an event's admin page without being signed in
- **THEN** they are led to signing in, and after that to this event

#### Scenario: Another admin address
- **WHEN** the site is published with another address in its settings, or without accounts
- **THEN** the earlier address no longer opens the pages

### Requirement: Overview shows what needs the admin
The overview SHALL list the events that wait for a decision, the oldest first, each with a link to its decision page; the sources with whether they are on, whether they have permission and when they were last collected; and the blocked senders with the day of the block.

#### Scenario: Waiting event
- **WHEN** an event waits for a decision and the admin opens the overview
- **THEN** it is listed and leads to the page where the admin decides

#### Scenario: Nothing to do
- **WHEN** nothing waits and nobody is blocked
- **THEN** the overview says so

### Requirement: Admin finds any event
The admin SHALL find events, public or not, by a part of the title or by the address of the event's page. At most 20 SHALL be shown, those still to come first, with a note if there are more. Each SHALL say whether it waits, is public, hidden, refused, over, or of a source that is off.

#### Scenario: Part of a title
- **WHEN** the admin searches for a part of a title, with capitals or without
- **THEN** all events with it are found, collected and sent ones, whatever their state

#### Scenario: Address of a page
- **WHEN** the admin pastes the address of an event's page
- **THEN** this event is found

#### Scenario: Signs with a meaning
- **WHEN** the admin searches for `%` or `_`
- **THEN** only titles with that sign are found

### Requirement: Admin hides any event and shows it again
The admin SHALL be able to hide each public event, collected or sent, and to show it again. A hidden event SHALL leave the list, and its page and calendar files SHALL say that they weren't found. Showing again SHALL NOT publish an event that waits or was refused. Hiding SHALL send no email.

#### Scenario: Hiding a collected event
- **WHEN** the admin hides a collected event and the source is collected again
- **THEN** the event stays hidden

#### Scenario: Hiding a sent event
- **WHEN** the admin hides a sent event
- **THEN** it is no longer public, its sender sees that in their events, and no email goes out

#### Scenario: Source is off
- **WHEN** the admin shows a hidden event whose source is off
- **THEN** the page says that it will be public once the source is on

#### Scenario: Showing again
- **WHEN** the admin shows a hidden event again
- **THEN** its page works at the same address

#### Scenario: Waiting or refused
- **WHEN** showing is asked for an event that waits or was refused
- **THEN** it stays unpublished, and the page says why

#### Scenario: Sent twice
- **WHEN** the same step is sent twice
- **THEN** the result is the same as once

### Requirement: Admin blocks a sender
The admin SHALL be able to block the sender of an event for as long as the address is stored. All events of the sender that wait SHALL be refused with a reason that names the block. The admin SHALL choose whether the sender's public events are hidden too. The admin's own address SHALL NOT be blocked.

#### Scenario: Blocking
- **WHEN** the admin blocks a sender with two waiting events and one public
- **THEN** both are refused, the sender hears it by email, and the public one stays

#### Scenario: Hiding too
- **WHEN** the admin also chooses to hide the public events
- **THEN** all events of this sender are hidden, and those of others aren't

#### Scenario: Sender no longer known
- **WHEN** the event was collected or its sender's address was deleted
- **THEN** the page offers no blocking

#### Scenario: Own address
- **WHEN** the admin tries to block the sender of an event sent from the admin's own address
- **THEN** nothing changes, and the page says why

### Requirement: Admin ends a block
The admin SHALL be able to end a block. It SHALL end by itself after 12 months, and the address SHALL then be deleted. What was refused or hidden SHALL stay so, but the sender SHALL be able to send a refused event again.

#### Scenario: Ending a block
- **WHEN** the admin ends a block and the sender sends an event
- **THEN** it waits for a decision as any other, also if the block had refused the same event

#### Scenario: Old block
- **WHEN** a block is 12 months old
- **THEN** the next daily deletion removes it

### Requirement: Admin's page says what became of a step
After each step the page SHALL say what happened, and SHALL work without scripts and with a keyboard. If the database doesn't answer, the page SHALL say that the step isn't confirmed. Addresses and search texts SHALL NOT appear in logs or, except for the search, in an address.

#### Scenario: Database can't be reached
- **WHEN** the database doesn't answer a step
- **THEN** the page says that it isn't confirmed and can be tried again

#### Scenario: Another site
- **WHEN** another website makes the admin's browser send a step
- **THEN** it is refused and nothing changes

### Requirement: Overview says how much waits
The admin's page SHALL show beside the headings how many events and changes wait for a decision, and how many reports are open. Without any it SHALL show no number and say that nothing waits. Only the admin SHALL see it.

#### Scenario: Something waits
- **WHEN** the admin opens the page while two events wait and one report is open
- **THEN** the headings say 2 and 1

#### Scenario: Nothing waits
- **WHEN** the admin opens the page while nothing waits
- **THEN** no heading has a number, and the page says that there is nothing

#### Scenario: Report closed
- **WHEN** the admin closes a report, or reloads the page after it
- **THEN** the number is that of the reports still open

#### Scenario: Another organiser
- **WHEN** an organiser who isn't the admin opens the page
- **THEN** they get "not found" and no number
