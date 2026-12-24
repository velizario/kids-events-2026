# event-collection Specification

## Purpose

Defines which events the site takes from official sources without anyone typing them, how they stay in step with the source, and what happens when a source can't be read.

## Requirements

### Requirement: Events are collected every day
The system SHALL read the programme of each source that is on once a day, for the current month and the two after it, and publish what it finds without approval. Someone with write access to the repository SHALL be able to start a collection of one source by hand. Visitors SHALL NOT be able to start one.

#### Scenario: New performance
- **WHEN** the theatre's programme has a new performance for children in one of its two halls and a collection runs
- **THEN** a parent sees it in the list on that day and at that Sofia time

#### Scenario: Month without a programme
- **WHEN** a month's page has its usual headings but no performances
- **THEN** the collection succeeds and the other months are stored

#### Scenario: Visitor
- **WHEN** a visitor looks for a way to start a collection
- **THEN** the site offers no address for it

### Requirement: Only events for children are taken
The system SHALL take shows that the theatre marks as for children or for families. It SHALL skip a show marked as for adults, with any other mark or none, or with a youngest age above 12, and name it in the log.

#### Scenario: Children's show
- **WHEN** a show is marked "детска"
- **THEN** it is published

#### Scenario: Family show without an age
- **WHEN** a show is marked "семейна" and its page states no age
- **THEN** it is published and its age is shown as not stated

#### Scenario: Show for adults
- **WHEN** a show is marked "за възрастни"
- **THEN** it is not stored, and the log names it as skipped

### Requirement: Incomplete entries are skipped
The system SHALL store a performance only when its title, date, time, place and link are known. It SHALL skip an incomplete one, name it in the log, and store the others.

#### Scenario: Other stage
- **WHEN** a performance is listed under "Представления на други сцени", which doesn't say where
- **THEN** it is skipped and the log names it
- **AND** performances of the same show in the theatre's own halls are stored

### Requirement: Details are never guessed
A collected event SHALL hold only what the theatre states: title, youngest age, hall, address, organiser, link to the show's page and description. Price, area, oldest age and end time SHALL stay empty when the theatre doesn't state them.

#### Scenario: Stated age
- **WHEN** a show's age badge is "4" or "4+"
- **THEN** the event is for ages from 4, without an upper limit

#### Scenario: No price
- **WHEN** the theatre's page has no price
- **THEN** the event page says that the price is not stated

#### Scenario: Bulgarian text
- **WHEN** the theatre's page arrives in the older encoding `windows-1251`
- **THEN** titles, places and descriptions are readable Bulgarian text

### Requirement: Description leaves out the people behind the show
The description SHALL be the theatre's text about the show, without formatting. The list of authors and performers SHALL NOT be stored. When that text itself contains such a list or is longer than 1,500 characters, the description SHALL stay empty.

#### Scenario: Usual show
- **WHEN** a show's page has a list of performers and a text about the story
- **THEN** the event page shows only the text about the story

#### Scenario: Credits inside the text
- **WHEN** the text about the show lists its director or performers
- **THEN** the event page says that the description is not stated

### Requirement: Collecting again creates no duplicates
Collecting the same programme again SHALL give the same events and performances as collecting it once. A collected event SHALL keep its address, also when its title or details change.

#### Scenario: Second collection
- **WHEN** the same programme is collected twice
- **THEN** each event and each performance is there once, at the same address

#### Scenario: Changed title
- **WHEN** the theatre changes a show's title
- **THEN** the event has the new title at its old address

#### Scenario: Show in two halls
- **WHEN** a show plays in both halls
- **THEN** there is one event for each hall, with its own address and performances

### Requirement: Performances that the theatre removed disappear
After a successful collection, upcoming performances from the theatre in the months read SHALL be exactly those in its programme. Past performances, and events that don't come from this source, SHALL stay as they are.

#### Scenario: Moved performance
- **WHEN** the theatre moves a performance from 11:00 to 12:00
- **THEN** the site shows it at 12:00 only

#### Scenario: Last performance removed
- **WHEN** a show has no performances left in the programme
- **THEN** it leaves the list, and its page still opens and says that there are no upcoming dates

#### Scenario: Other events
- **WHEN** a collection runs
- **THEN** an event that doesn't come from this source is unchanged

#### Scenario: Hidden event
- **GIVEN** the administrator unpublished a collected event
- **WHEN** a collection finds it again
- **THEN** it stays unpublished

### Requirement: Suspicious collections change nothing
When a collection would remove more than half of the source's upcoming performances in the months read, it SHALL change nothing and fail. Someone with write access to the repository SHALL be able to accept that result by hand.

#### Scenario: Programme suddenly almost empty
- **GIVEN** 20 upcoming performances are stored
- **WHEN** a collection finds only 5 of them
- **THEN** all 20 stay, and the collection is marked as failed

#### Scenario: Accepted by hand
- **WHEN** the owner has checked the theatre's site and starts a collection that accepts fewer performances
- **THEN** the 5 stay and the other 15 disappear

### Requirement: Failed collections change nothing and are reported
When a page can't be reached or doesn't look as expected, the whole collection SHALL fail without changing any event, and the owner SHALL get an email. It SHALL NOT try to get around a refusal.

#### Scenario: Theatre's site is down or refuses
- **WHEN** a page doesn't answer in time, or answers with an error or a refusal
- **THEN** nothing changes, the collection is marked as failed, and no further page is requested

#### Scenario: Changed page
- **WHEN** a month's page lacks its heading or one of the halls, or a date doesn't fall on the weekday beside it
- **THEN** nothing changes, and the log says what was unexpected

#### Scenario: Database can't be reached
- **WHEN** the events can't be stored
- **THEN** none of them is stored and the collection is marked as failed

### Requirement: Collection is considerate and honest
The system SHALL request one page of a source at a time, at least five seconds apart, and each page at most once in a collection. It SHALL identify itself by the site's name, not as a browser.

#### Scenario: Show with many dates
- **WHEN** a show has ten performances in the programme
- **THEN** its page is requested once

### Requirement: Sources need recorded permission
A source SHALL be collected only when the repository records that its terms and robots.txt were checked, when permission was given and what it allows. This SHALL hold also when the source is switched on. The record SHALL NOT contain personal details.

#### Scenario: Source without a record
- **WHEN** a collection is started for a source without a record
- **THEN** it fails before any page is requested

#### Scenario: Permission still open
- **GIVEN** a source whose record says that nobody has agreed yet
- **WHEN** it is switched on and a collection is started
- **THEN** it fails before any page is requested, and says that the permission is missing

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
When a source had no successful collection for more than 36 hours, the owner SHALL be told by one email from the site, if it has email settings, and by the daily check outside the site, which SHALL fail each day. When the source's events are left out of the list, the site SHALL send one more email. All of them SHALL name the source, since when, and what to do. They SHALL end when the source is collected again, or when the owner ends them for a source stopped on purpose.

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

### Requirement: Owner can switch a source off
Each source SHALL have a switch in the database that only the administrator can change. A new source SHALL be off. A source that is off SHALL NOT be asked for any page, SHALL NOT have a collection stored, and SHALL cause no reminders. Switching off SHALL delete nothing.

#### Scenario: Daily run of a source that is off
- **WHEN** the daily collection of a source that is off starts
- **THEN** it requests no page, says in its log that the source is off, and doesn't count as failed

#### Scenario: Switched off while it is read
- **GIVEN** a collection that has started
- **WHEN** the source is switched off before the collection is stored
- **THEN** nothing is stored and the collection is marked as failed

#### Scenario: No reminders
- **GIVEN** a source without a successful collection for days
- **WHEN** it is off
- **THEN** the owner gets no email about it and the daily check doesn't name it

#### Scenario: Switched on
- **WHEN** a source is switched on and isn't collected successfully within 36 hours
- **THEN** the owner is told as about any quiet source, also if it was never collected

#### Scenario: Someone else
- **WHEN** a visitor, a signed-in user or the collection job tries to change the switch
- **THEN** the request is refused

### Requirement: Sources don't depend on each other
Each source SHALL be collected on its own. A failure of one SHALL NOT keep another from being collected.

#### Scenario: One theatre's site is down
- **WHEN** the opera's site doesn't answer during the daily collection
- **THEN** the opera's collection is marked as failed and the puppet theatre's events are up to date

### Requirement: Children's performances of the opera
From the Sofia Opera and Ballet, the system SHALL take the performances in its calendar that it marks as for children, for the current month and the two after it, with title, date, time, hall, address and link, and the youngest age if the performance's page states it. It SHALL store no description, price or names.

#### Scenario: Stated age
- **WHEN** a performance's page says "Подходящо за деца над 3 годишна възраст"
- **THEN** the event is for ages from 3

#### Scenario: Not for children
- **WHEN** the calendar has a performance without the mark for children
- **THEN** it isn't stored

#### Scenario: On tour
- **WHEN** a performance's address isn't in Sofia
- **THEN** it is skipped and the log names it

### Requirement: Children's shows of Theatre Sofia
From Theatre "Sofia", the system SHALL take the shows in its children's repertoire, with the dates on each show's page in the current month and the two after it, title, stage, address and link, and the youngest age if the page states it. It SHALL store no description, price or names.

#### Scenario: Stated age
- **WHEN** a show's page says "за малки и големи деца (над 4 години)"
- **THEN** the event is for ages from 4

#### Scenario: Another stage
- **WHEN** a date is at a stage whose address we don't know
- **THEN** it is skipped and the log names it

#### Scenario: Date and weekday disagree
- **WHEN** a date doesn't fall on the weekday beside it
- **THEN** the collection fails and nothing changes

### Requirement: Admin's page switches a source
The admin SHALL be able to switch each source on or off on the admin's page. A source without a recorded permission SHALL NOT be switched on there. The database SHALL hold the same permissions as the repository's records.

#### Scenario: Switching off
- **WHEN** the admin switches a source off
- **THEN** its events aren't public any more, and nothing is deleted

#### Scenario: No permission
- **WHEN** the admin's page is asked to switch on a source without permission
- **THEN** it stays off, and the page says why
