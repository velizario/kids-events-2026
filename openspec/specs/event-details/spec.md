# event-details Specification

## Purpose

Gives each children's event a page of its own, where a parent without an account learns what they need to decide and goes on to the organiser, their calendar or the way there.

## Requirements

### Requirement: Every published event has its own page
Each published event SHALL have one page at a permanent address, open to visitors and signed-in users alike. The page SHALL keep working after the event's last date. An event that is unpublished or doesn't exist SHALL give the same 404 page to everyone.

#### Scenario: Published event
- **WHEN** a visitor without an account opens the address of a published event
- **THEN** the answer has status 200 and shows that event, with its title in the page title

#### Scenario: Unpublished event
- **WHEN** a visitor or a signed-in user opens the address of an unpublished event
- **THEN** the answer has status 404 and says nothing about the event

#### Scenario: Unknown event
- **WHEN** a visitor opens an event address with an ID that no event has
- **THEN** the answer has status 404

#### Scenario: Invalid address
- **WHEN** a visitor opens an event address whose ID is not written as an event ID
- **THEN** the answer has status 404 and the database is not asked

### Requirement: Page says what a parent needs to decide
The page SHALL show the picture for the event's category, the title, ages, price in euro, place, address, area, description and organiser. Ages and prices SHALL be written as on the event's card. Line breaks in the description SHALL be kept, and nothing in it SHALL be treated as page code.

#### Scenario: Complete event
- **GIVEN** an event for ages 3 to 7, for 8 euro, at "Примерен куклен театър", ул. „Примерна“ 1, Център, with a description and an organiser
- **WHEN** a visitor opens its page
- **THEN** the page shows all of these, with "3–7 г." and "8 €"

#### Scenario: Description that contains page code
- **GIVEN** a description containing `<script>`
- **WHEN** a visitor opens the event's page
- **THEN** it is shown as text and nothing runs

### Requirement: Missing details are named on the page
When an event's ages, price, place, address, area, description or organiser are not known, the page SHALL say that this detail is not stated. It SHALL NOT fill in a value.

#### Scenario: Nothing but title and time
- **GIVEN** an event with only a title, a category and a start time
- **WHEN** a visitor opens its page
- **THEN** each of the seven details is named as not stated
- **AND** there is no link to an organiser and no link to directions

### Requirement: Page shows all remaining dates
The page SHALL show every performance that hasn't ended, grouped by Sofia day, earliest first, with the weekday, date and 24-hour Sofia time, and the end time when it is known. A performance with no known end SHALL count as ended when it starts. When more than three days remain, the page SHALL first show three, say how many more there are, and show those in one step.

#### Scenario: Several days
- **GIVEN** an event on Friday at 11:00 and 16:00 and on Saturday at 11:00
- **WHEN** a visitor opens its page before Friday
- **THEN** Friday is shown with 11:00 and 16:00, each on a line of its own, and then Saturday with 11:00

#### Scenario: Some dates have passed
- **GIVEN** an event that ended on Friday and also takes place on Saturday
- **WHEN** a visitor opens its page on Saturday before the start
- **THEN** only Saturday is shown

#### Scenario: Day when the clocks change
- **GIVEN** an event at 11:00 Sofia time on Sunday 28 March 2027, the day summer time starts
- **WHEN** a visitor opens its page before that day
- **THEN** the page shows Sunday, 11:00

#### Scenario: Six days
- **GIVEN** an event on six different days
- **WHEN** a visitor opens its page
- **THEN** the first three days are in view and „Покажете още 3 дни“ follows them
- **AND** choosing it shows the other three, also with a keyboard and without scripts

#### Scenario: Four days
- **GIVEN** an event on four different days
- **WHEN** a visitor opens its page
- **THEN** the first three days are in view and „Покажете още 1 ден“ follows them

#### Scenario: Three days
- **GIVEN** an event on three different days
- **WHEN** a visitor opens its page
- **THEN** all three are in view and nothing offers more

#### Scenario: Page is opened again
- **GIVEN** a visitor who has shown all days
- **WHEN** they open the page anew
- **THEN** the first three days are in view again, and nothing about their choice was stored or sent

### Requirement: Page without remaining dates says so
When no performance remains, the page SHALL say that there are no upcoming dates and show the last one, if there was any. It SHALL NOT offer to add a date to a calendar.

#### Scenario: Event is over
- **GIVEN** an event whose only performance ended yesterday
- **WHEN** a visitor opens its page
- **THEN** the page says that there are no upcoming dates, and shows yesterday's date as the last one

#### Scenario: Event that never had a date
- **GIVEN** a published event without performances
- **WHEN** a visitor opens its page
- **THEN** the page says that there are no upcoming dates

### Requirement: Parent can go on to the organiser
When the organiser's link is known, the page SHALL offer it as a clearly visible link that says it leads to the organiser's site. When it is not known, there SHALL be no such link.

#### Scenario: Known link
- **WHEN** a visitor opens the page of an event with an organiser's link and follows it
- **THEN** the organiser's page opens

#### Scenario: Unknown link
- **WHEN** a visitor opens the page of an event without an organiser's link
- **THEN** there is no link to an organiser

### Requirement: Parent can share an event
The page SHALL offer to share the event's title and address through the device's own sharing. Where the device has none, it SHALL copy the address and say so. Stopping halfway SHALL NOT be reported as an error.

#### Scenario: Device with sharing
- **WHEN** a visitor taps the share button on a device that can share
- **THEN** the device's sharing opens with the event's title and address

#### Scenario: Device without sharing
- **WHEN** a visitor taps the share button on a device that can't share
- **THEN** the event's address is copied, and the page says so, also to screen readers

#### Scenario: Visitor changes their mind
- **WHEN** a visitor closes the device's sharing without choosing anything
- **THEN** the page shows no error

#### Scenario: Copying fails
- **WHEN** the address can't be copied
- **THEN** the page says so

### Requirement: Parent can add a date to their calendar
Each remaining performance SHALL have a link that gives a standard calendar file with the title, start, place and address when known, and the address of the event's page. The end SHALL be included only when it is known. Adding the same performance again SHALL carry the same identity, so that a calendar can recognise it.

#### Scenario: Known end
- **GIVEN** a performance from 10:30 to 11:15 Sofia time
- **WHEN** a visitor follows its calendar link
- **THEN** the file holds one entry with that start and end, whatever time zone the device is in

#### Scenario: Unknown end
- **GIVEN** a performance at 10:30 with no end time
- **WHEN** a visitor follows its calendar link
- **THEN** the entry has a start and no end or duration

#### Scenario: Text with special characters
- **GIVEN** a long Bulgarian title with a comma, a semicolon and a line break
- **WHEN** a visitor follows the calendar link
- **THEN** the entry's title reads the same as on the page, with the line break kept or shown as a space

#### Scenario: Performance that can't be added
- **WHEN** a calendar file is requested for an unpublished or unknown event, or for a start that is not among the event's remaining performances
- **THEN** the answer has status 404

### Requirement: Parent can get directions
When the address is known, the page SHALL have a link that opens directions to it in a map service. When it is not known, there SHALL be no such link, even if the place is known.

#### Scenario: Known address
- **WHEN** a visitor follows the directions link
- **THEN** the map service opens with the event's address in Sofia as the destination

#### Scenario: Only the place is known
- **GIVEN** an event with a place but no address
- **WHEN** a visitor opens its page
- **THEN** the place is shown, the address is named as not stated, and there is no directions link

### Requirement: Page works without scripts
The server SHALL send the event page complete, with headings and machine-readable times. Without scripts, everything on it SHALL work except sharing, whose button SHALL then not be shown.

#### Scenario: Page without scripts
- **WHEN** an event page is fetched without running any script
- **THEN** it has all details, the dates and the links to the organiser, calendar files, directions and event list, and no share button

### Requirement: Failure to load an event is visible
When an event can't be loaded, or loading takes longer than 3 seconds, its page and its calendar files SHALL answer with status 503 and SHALL NOT say that the event doesn't exist. The failure SHALL be logged with its cause and a request ID, without personal data.

#### Scenario: Database can't be reached
- **WHEN** a visitor opens an event page or a calendar file while the database can't be reached
- **THEN** the answer has status 503

#### Scenario: Database never replies
- **WHEN** a visitor opens an event page and the database never answers
- **THEN** the error page arrives after about 3 seconds

#### Scenario: Failure is logged
- **WHEN** loading an event fails
- **THEN** one structured log entry holds the cause and the request ID

### Requirement: Page shows when the event was last checked
The page of a collected event SHALL show, in Bulgarian, the Sofia date on which it was last checked at its source. The page of any other event SHALL NOT claim a check.

#### Scenario: Collected event
- **WHEN** a visitor opens an event that was last checked on 23 December
- **THEN** the page says that it was last checked on 23 December

#### Scenario: Event that wasn't collected
- **WHEN** a visitor opens an event without a source
- **THEN** the page says nothing about a check

### Requirement: Page warns about an event that wasn't checked for long
When a collected event with a remaining date was last checked at its source more than 3 days ago, its page SHALL warn, before the dates, that the event may have been changed or cancelled, name the Sofia day of the last check and advise to ask the organiser. The page SHALL stay at its address, also after the event left the list, and its other parts SHALL work as before.

#### Scenario: Not checked for four days
- **WHEN** a visitor opens an event with a coming date that was last checked four days ago
- **THEN** they read the warning before the dates, also with a screen reader and without scripts

#### Scenario: Not in the list any more
- **WHEN** a visitor opens a saved link to an event that was last checked 11 days ago
- **THEN** the page opens with status 200 and shows the warning

#### Scenario: Checked yesterday
- **WHEN** a visitor opens an event that was last checked yesterday
- **THEN** there is no warning

#### Scenario: Event is over
- **WHEN** a visitor opens a collected event without a remaining date
- **THEN** there is no warning, however long ago the check was

#### Scenario: Event that wasn't collected
- **WHEN** a visitor opens an event without a source
- **THEN** there is no warning

### Requirement: Events of a source that is off aren't public
While a source is switched off, its events SHALL be treated as unpublished: not in the list, and their addresses and calendar files answer like those of an event that doesn't exist. Switching it on again SHALL bring them back at the same addresses.

#### Scenario: Switched off
- **WHEN** a visitor or a signed-in user opens the page of an event whose source was switched off
- **THEN** the answer has status 404 and says nothing about the event

#### Scenario: Switched on again
- **WHEN** the owner switches the source on again
- **THEN** the event's page works at its old address

#### Scenario: Other events
- **WHEN** a source is switched off
- **THEN** events of other sources and those that people sent stay public

### Requirement: Page of a cancelled event says so
The page of a cancelled event SHALL stay at its address and say before everything else that the event is cancelled, also in its title and in shared links. It SHALL still show the dates, so that parents recognise it, and the link to the organiser. It SHALL NOT offer calendar files, and requests for them SHALL answer with status 404.

#### Scenario: Parent opens a saved link
- **WHEN** a parent opens the page of a cancelled event
- **THEN** it says that the event is cancelled, and offers no calendar file

#### Scenario: Search engine reads it
- **WHEN** a search engine reads the page
- **THEN** its data for search engines says that the event is cancelled

### Requirement: Calendar links can be told apart
The name of each link to a calendar file SHALL say the day and the start of its performance to screen readers, and SHALL begin with the words that are seen.

#### Scenario: Two performances on one day
- **GIVEN** an event on Friday 9 January 2099 at 11:00 and 16:00
- **WHEN** a screen reader lists the links of its page
- **THEN** it reads „В календара: Петък, 9 януари 2099 г., 11:00“ and the same with 16:00

### Requirement: Page suits phones and wide screens
The page SHALL be one column on a phone and SHALL use the width of a wide screen, for every visitor alike. The card, the dates, the place and the description SHALL be read in the same order on both. The link to the organiser's site SHALL come last on a phone, and after the place on a wide screen. On a phone the link to the organiser's site SHALL stay in reach while the parent reads, without covering what has the focus.

#### Scenario: Phone
- **WHEN** a parent opens an event on a screen 390 pixels wide
- **THEN** its card, dates, place and description follow one another, and the organiser's link is in view at the bottom of the screen

#### Scenario: Wide screen
- **WHEN** a parent opens an event on a screen 1280 pixels wide
- **THEN** the dates, the place and the organiser's link stand beside the event's card
- **AND** the page has only one link to the organiser that can be seen or heard

#### Scenario: Narrow phone
- **GIVEN** an event with a long title and a performance with a known end
- **WHEN** its page is shown on a screen 320 pixels wide
- **THEN** nothing is cut off and nothing scrolls sideways

### Requirement: Those who check an event see all its days
Where an event is shown to be checked, the event SHALL look as on its page, in one column and with every day in view. This applies to the preview, open to every sender, and to the pages for deciding on an event and for managing it, open only to the admin.

#### Scenario: Sender looks at the preview
- **WHEN** a sender asks for the preview of an event on five days
- **THEN** all five days are in view, and nothing has to be opened

#### Scenario: Admin decides
- **WHEN** the admin opens the link for deciding on an event on five days
- **THEN** all five days are in view

#### Scenario: Somebody else
- **WHEN** a visitor without the admin's link, or a signed-in person who isn't the admin, asks for the pages for deciding or managing
- **THEN** they are refused as before and see nothing of the event
