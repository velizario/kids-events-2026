# event-search Specification

## Purpose

Lets a parent narrow the list of upcoming events to those that suit their child, their free time and their budget, without hiding events whose details aren't known.

## Requirements

### Requirement: Parent can filter the list
Every visitor SHALL be able to filter the list of upcoming events by day of the week, time of day, child's age, category, area and price, without an account. An event SHALL be listed only when it fits every filter that has a choice. Within day, time of day and category, more than one choice SHALL be possible, and any of them fits.

#### Scenario: Two filters
- **GIVEN** a workshop on Saturday, a workshop on Monday and a concert on Saturday
- **WHEN** a visitor chooses Saturday and workshops
- **THEN** only the workshop on Saturday is listed

#### Scenario: Several choices in one filter
- **GIVEN** events on Wednesday, Friday and Saturday
- **WHEN** a visitor chooses Wednesday and Saturday
- **THEN** the events on Wednesday and Saturday are listed, soonest first

#### Scenario: Unpublished event
- **GIVEN** an unpublished event that fits the chosen filters
- **WHEN** a visitor or a signed-in user filters the list
- **THEN** that event is not listed

### Requirement: Day and time follow each performance in Sofia
Day of the week and time of day SHALL be those of a performance's start in Sofia. Morning SHALL be before 12:00, afternoon from 12:00 until before 17:00, and evening from 17:00. One performance SHALL fit both filters, and a card SHALL show only the performances that fit.

#### Scenario: Limits of the day
- **GIVEN** performances at 11:59, 12:00, 16:59 and 17:00
- **WHEN** a visitor chooses the afternoon
- **THEN** only those at 12:00 and 16:59 are shown

#### Scenario: Day and time belong together
- **GIVEN** an event on Saturday at 16:00 and on Sunday at 10:00
- **WHEN** a visitor chooses Saturday and the morning
- **THEN** that event is not listed

#### Scenario: Event with several performances
- **GIVEN** an event on Saturday at 11:00 and 16:00
- **WHEN** a visitor chooses the afternoon
- **THEN** its card shows only 16:00

#### Scenario: Just after midnight
- **GIVEN** an event on Saturday at 00:30 Sofia time, which is still Friday in UTC
- **WHEN** a visitor chooses Saturday
- **THEN** the event is listed

### Requirement: Age fits the event's range
A visitor SHALL be able to choose one age from 0 to 12. An event SHALL fit when the age isn't below its youngest or above its oldest age. When only one of the two is known, only that one SHALL count.

#### Scenario: Range
- **GIVEN** an event for ages 3 to 7
- **WHEN** a visitor chooses 3 or 7
- **THEN** it is listed
- **AND** it is not listed for 2 or 8

#### Scenario: Only a youngest age
- **GIVEN** an event for ages from 4
- **WHEN** a visitor chooses 12
- **THEN** it is listed among the matches
- **AND** it is not listed for 3

### Requirement: Price fits the budget
A visitor SHALL be able to choose free events, or those up to 10 or up to 20 euro. Free SHALL mean that the lowest and the highest price are 0. The other two SHALL compare the lowest price.

#### Scenario: Up to 10 euro
- **GIVEN** events for 0 €, 7,50–12 €, from 10 € and 12 €
- **WHEN** a visitor chooses up to 10 €
- **THEN** the first three are listed

#### Scenario: Free
- **GIVEN** an event with both prices 0 and one for 5 €
- **WHEN** a visitor chooses free events
- **THEN** only the first is listed

### Requirement: Area is one of the city's districts
A visitor SHALL be able to choose one of Sofia's 24 districts, in Bulgarian alphabetical order. An event SHALL fit when that district is stated as its area.

#### Scenario: Chosen district
- **GIVEN** an event in Лозенец and one in Младост
- **WHEN** a visitor chooses Лозенец
- **THEN** only the event in Лозенец is listed

### Requirement: Events that may not match are listed apart
An event that doesn't state its ages, area or price SHALL NOT be hidden by a filter on that detail, nor be shown as a match. When it fits all other filters, it SHALL come in a separate part below all matches, with a heading and an explanation. That part SHALL be sorted like the list. A price from 0 euro without a highest one counts as not stated when free events are chosen.

#### Scenario: Age not stated
- **GIVEN** an event for ages 3 to 7 on Sunday and one without ages on Saturday
- **WHEN** a visitor chooses the age 5
- **THEN** the event on Sunday comes first
- **AND** the one on Saturday is below it, in the part for events that may not match

#### Scenario: Another filter rules it out
- **GIVEN** a concert without ages
- **WHEN** a visitor chooses the age 5 and workshops
- **THEN** the concert is not listed

#### Scenario: One detail doesn't fit
- **GIVEN** an event without an area, for ages 8 to 12
- **WHEN** a visitor chooses Лозенец and the age 5
- **THEN** it is not listed

#### Scenario: Only events that may not match
- **GIVEN** no event states its area
- **WHEN** a visitor chooses Лозенец
- **THEN** the page says that no event is certain to match, and lists the events in the separate part

#### Scenario: More than 25 matches
- **GIVEN** 30 matches and 5 events that may not match
- **WHEN** a visitor scrolls to the end
- **THEN** the separate part comes once, after all 30 matches

### Requirement: Nothing found is explained
When no event is listed because of the filters, the page SHALL say that no events fit them and offer to clear them. It SHALL NOT say that there are no upcoming events.

#### Scenario: No match
- **WHEN** a visitor chooses filters that no event fits
- **THEN** the page says so, with a link to the list without filters

### Requirement: Chosen filters are visible and can be cleared
While filters are chosen, the page SHALL name all of them above the list, also when the filter panel is closed, and offer one link that clears them. The panel SHALL show them as chosen when it is opened.

#### Scenario: Filtered list
- **WHEN** a visitor has chosen Saturday and the age 5
- **THEN** the page names both above the list, and the panel has both chosen

#### Scenario: Clearing
- **WHEN** the visitor follows the link that clears the filters
- **THEN** all upcoming events are listed and no filter is chosen

### Requirement: Filters are part of the address
The address of the list SHALL hold the chosen filters, so that opening it again gives the same filters. The site SHALL NOT remember them for later visits. An address with an unknown value SHALL give status 404 without asking the database. An empty value SHALL count as no choice.

#### Scenario: Shared list
- **WHEN** someone opens the address of a filtered list on another device
- **THEN** the same filters are chosen there

#### Scenario: Unknown value
- **WHEN** a list or more of its events is requested with day 8, the age 13, the age "5a", two ages, or an unknown time, category, area or price
- **THEN** the answer has status 404 and the database is not asked

#### Scenario: Next visit
- **WHEN** a visitor who chose filters later opens the home page's own address
- **THEN** no filter is chosen

### Requirement: The list keeps its behaviour with filters
Loading more, returning from an event, refreshing an old list and trying again SHALL keep the chosen filters. After filters are applied, the list SHALL start from its beginning with the panel closed, and screen readers SHALL be told that the list changed.

#### Scenario: Loading more
- **GIVEN** 30 matches
- **WHEN** a visitor scrolls to the end of the filtered list
- **THEN** the other 5 matches are added, and no other event

#### Scenario: Back from an event
- **WHEN** a visitor opens an event from a filtered list and goes back
- **THEN** the same filtered list is there, at the same place

#### Scenario: Back to the earlier choice
- **WHEN** a visitor applies other filters and then goes back in the browser
- **THEN** the earlier filters are chosen, with their list

#### Scenario: Database can't be reached
- **WHEN** a visitor applies filters while the database can't be reached
- **THEN** the answer has status 503 with the error page, and doesn't say that no events fit

### Requirement: Filters work without scripts and for everyone
The filters SHALL work without scripts, with a button that applies them. Each SHALL have a name that screen readers read, work with a keyboard and fit a screen 320 pixels wide. A chosen option SHALL NOT be marked by colour alone.

#### Scenario: Without scripts
- **WHEN** a visitor without scripts chooses filters and presses the button
- **THEN** the filtered list opens, and its link to the next part keeps the filters

#### Scenario: Narrow phone
- **WHEN** the open panel is shown on a screen 320 pixels wide
- **THEN** every choice can be read and tapped, and nothing scrolls sideways

### Requirement: The chosen age isn't recorded
The site SHALL NOT store which filters a visitor chose, and its logs SHALL NOT hold them. They SHALL NOT be passed on to other sites.

#### Scenario: Failed load
- **WHEN** loading a filtered list fails
- **THEN** the log entry holds the cause and the request ID, and none of the filters

#### Scenario: Logs of requests
- **WHEN** the online site logs a request for a filtered list
- **THEN** the logged address has nothing after `?`

### Requirement: Shortcuts choose common filters
The home page SHALL offer three links beside the filters, open to every visitor: „Събота и неделя“, „Безплатни“ and „Сутрин“. Each SHALL open the list with exactly that filter, in place of those chosen before, starting from the top. They SHALL work without scripts. Screen readers SHALL be told that the list changed.

#### Scenario: Weekend
- **WHEN** a parent follows „Събота и неделя“
- **THEN** the list has only events on Saturdays and Sundays, and its address is that of the same choice in the filters

#### Scenario: Free events
- **GIVEN** a free event, one for 8 euro and one whose price isn't known
- **WHEN** a parent follows „Безплатни“
- **THEN** the free one is listed, the one for 8 euro isn't, and the third is among those that may not match

#### Scenario: Other filters were chosen
- **GIVEN** a list filtered by age 5
- **WHEN** a parent follows „Сутрин“
- **THEN** only the morning is chosen, and the page says so

#### Scenario: Back, reload and a lost connection
- **WHEN** a parent who followed a shortcut goes back, reloads the page or loses the connection
- **THEN** the same happens as after choosing that filter in the panel

### Requirement: The chosen shortcut is marked
When exactly the filter of a shortcut is chosen, that shortcut SHALL be marked, also for screen readers and not by colour alone. With any other choice none SHALL be marked.

#### Scenario: Chosen in the panel
- **WHEN** a parent chooses only Saturday and Sunday in the filters
- **THEN** „Събота и неделя“ is marked

#### Scenario: One more filter
- **WHEN** a parent has chosen Saturday, Sunday and the age 5
- **THEN** no shortcut is marked

#### Scenario: Narrow phone
- **WHEN** the filters and shortcuts are shown on a screen 320 pixels wide
- **THEN** each can be read, is at least 44 pixels high, and nothing scrolls sideways
