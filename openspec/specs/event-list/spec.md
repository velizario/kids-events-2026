# event-list Specification

## Purpose

Shows parents in Sofia, on a phone and without an account, which children's events they can go to next, on any day of the week.

## Requirements

### Requirement: Home page lists the next events
The home page SHALL list the published events that are still to come or still running, soonest first, starting from the moment of the visit, except collected events that are out of date. It SHALL have no end date and need no account. When a visitor has chosen filters, it SHALL list only the events that `event-search` allows.

#### Scenario: Events on different days
- **GIVEN** published events on Friday 25 December, Saturday 26 December and Wednesday 6 January
- **WHEN** a visitor without an account opens the home page on Thursday 24 December
- **THEN** all three are listed, in that order

#### Scenario: Unpublished event
- **GIVEN** an upcoming event that is not published
- **WHEN** a visitor opens the home page
- **THEN** that event is not listed

#### Scenario: No upcoming events
- **GIVEN** no published event is still to come or running
- **WHEN** a visitor opens the home page without filters
- **THEN** the page says that there are no upcoming events at the moment

### Requirement: Every day of the week is treated the same
Whether an event is listed, its position and what its card says SHALL NOT depend on the day of the week. Weekend days MAY look different, but the day SHALL always be readable as text.

#### Scenario: Friday and Saturday
- **GIVEN** two events that differ only in their day, one on Friday and one on Saturday
- **WHEN** a visitor opens the home page on the Thursday before
- **THEN** both are listed with the same details on their cards, Friday's first

### Requirement: Events are grouped by day and sorted by time
The list SHALL have one section for each day that has events, headed with the weekday and date in Bulgarian, plus the year when it is not the current one. Days follow Sofia time. Within a day, cards SHALL be sorted by the earliest time they show, and cards with the same time by title in Bulgarian alphabetical order. Events that may not match the chosen filters SHALL form a second list of this kind below the first.

#### Scenario: Order across days
- **GIVEN** events on Friday at 10:00, Thursday at 16:00 and Thursday at 10:30
- **WHEN** a visitor opens the home page on the Wednesday before
- **THEN** the order is Thursday 10:30, Thursday 16:00, Friday 10:00, under one heading per day

#### Scenario: Same start time
- **GIVEN** "Ябълка" and "Агънце" both on Friday at 11:00
- **WHEN** a visitor opens the home page before that day
- **THEN** "Агънце" comes before "Ябълка"

#### Scenario: Days follow Sofia time
- **GIVEN** an event starting on Saturday at 00:30 Sofia time, which is still Friday in UTC
- **WHEN** a visitor opens the home page before that day
- **THEN** the event is under Saturday, at 00:30

#### Scenario: Day when the clocks change
- **GIVEN** an event at 11:00 Sofia time on Sunday 28 March 2027, the day summer time starts
- **WHEN** a visitor opens the home page before that day
- **THEN** the event is under Sunday, at 11:00

#### Scenario: Next year
- **GIVEN** an event on 6 January 2027
- **WHEN** a visitor opens the home page in December 2026
- **THEN** its day heading includes the year 2027

#### Scenario: Same day in both lists
- **GIVEN** a match on Friday, and an event on the same Friday that may not match
- **WHEN** a visitor opens the filtered list
- **THEN** each is under a heading for Friday in its own list

### Requirement: One card per event and day
An event with several performances on one day SHALL appear as one card for that day, showing all the times still in the list, earliest first. With a filter on the time of day, only the times that fit it SHALL be in the list. An event on several days SHALL have a card on each.

#### Scenario: Several performances
- **GIVEN** an event on Friday at 11:00 and 16:00 and on Saturday at 11:00
- **WHEN** a visitor opens the home page before Friday
- **THEN** Friday has one card for it showing 11:00 and 16:00, and Saturday has one showing 11:00

#### Scenario: Filtered by time of day
- **GIVEN** an event on Friday at 11:00 and 16:00
- **WHEN** a visitor filters the list by the morning
- **THEN** its card shows 11:00 only

### Requirement: Events stay until they end
A performance SHALL leave the list when it ends. If its end time is not known, it SHALL leave when it starts. A card SHALL leave when none of its performances that day remain.

#### Scenario: Started event with a known end
- **GIVEN** an event from 11:00 to 12:00
- **WHEN** a visitor opens the home page that day at 11:20
- **THEN** the event is listed

#### Scenario: Ended event
- **GIVEN** an event from 11:00 to 12:00
- **WHEN** a visitor opens the home page that day at 12:00
- **THEN** the event is not listed

#### Scenario: Started event without an end time
- **GIVEN** an event at 11:00 with no end time
- **WHEN** a visitor opens the home page that day at 11:20
- **THEN** the event is not listed

#### Scenario: Earlier performance has ended
- **GIVEN** an event from 11:00 to 12:00 and from 16:00 to 17:00 on the same day
- **WHEN** a visitor opens the home page that day at 13:00
- **THEN** its card shows only the 16:00 performance and is sorted by 16:00

### Requirement: The list comes 25 cards at a time
The home page SHALL first show at most 25 cards. As the visitor nears the end of the list, the next 25 at most SHALL be added below without a click, until there are no more. The page SHALL then say that these are all the events.

#### Scenario: 100 cards
- **GIVEN** 100 cards to show
- **WHEN** a visitor opens the home page and scrolls to the end each time
- **THEN** 25, 50, 75 and then 100 cards are shown, and then the message that these are all

#### Scenario: Exactly one page
- **GIVEN** 25 cards to show
- **WHEN** a visitor opens the home page
- **THEN** all 25 are shown with the message that these are all, and nothing more is loaded

#### Scenario: A day is split between two loads
- **GIVEN** card 25 and card 26 are on the same day
- **WHEN** the visitor scrolls and more cards are added
- **THEN** both cards are under one heading for that day

#### Scenario: Time passes while scrolling
- **GIVEN** a visitor has 25 cards on screen and one of those events ends
- **WHEN** they scroll and more cards are added
- **THEN** no card is skipped or shown twice because of it

#### Scenario: A new event appears while scrolling
- **GIVEN** a visitor has 25 cards on screen and a new event is published that belongs among them
- **WHEN** they scroll and more cards are added
- **THEN** no card is shown twice

### Requirement: Failed loading keeps the list
When more cards can't be loaded, the cards already shown SHALL stay, and the page SHALL say so and offer to try again. Loading and its result SHALL be announced to screen readers.

#### Scenario: Connection lost while scrolling
- **GIVEN** a visitor has 25 cards on screen
- **WHEN** loading more fails
- **THEN** the 25 cards stay, with a message and a way to try again

#### Scenario: Trying again
- **GIVEN** loading more has failed
- **WHEN** the visitor tries again and it works
- **THEN** the next cards are added and the message is gone

### Requirement: List works without scripts
Each part of the list SHALL also be a page of its own that the server sends complete, with a link to the next part, so that search engines and browsers without scripts can reach every event. It SHALL use headings, lists and machine-readable times.

#### Scenario: Page without scripts
- **GIVEN** 30 cards to show
- **WHEN** the home page is fetched without running any script
- **THEN** the answer contains the first 25 cards with their day headings and times, and a link to the page with the other 5

#### Scenario: Page after the last one
- **WHEN** a visitor opens a list page after the last one
- **THEN** it says that there are no more events and links to the start of the list

#### Scenario: Invalid page address
- **WHEN** a request for part of the list has a page number that is not a whole number from 1 to 400, or a time that is invalid or in the future
- **THEN** the answer has status 404 and the database is not asked

### Requirement: Card says what a parent needs to choose
Each card SHALL show a picture for the event's category, the title, the times in 24-hour Sofia time, the ages, the area and the price in euro. An end time SHALL be shown when it is known. The picture is decoration and SHALL NOT be read out by screen readers.

#### Scenario: Complete event
- **GIVEN** an event from 10:30 to 11:15, for ages 3 to 7, in Център, for 8 euro
- **WHEN** a visitor sees its card
- **THEN** the card shows the title, "10:30–11:15", "3–7 г.", "Център" and "8 €"

#### Scenario: Open-ended ages
- **WHEN** an event states only a youngest age of 5, or only an oldest age of 6
- **THEN** its card shows "от 5 г." or "до 6 г."

#### Scenario: Price range
- **WHEN** an event costs from 7.50 to 12 euro
- **THEN** its card shows "7,50–12 €"

#### Scenario: Only a lowest price
- **WHEN** only an event's lowest price is known, 8 euro
- **THEN** its card shows "от 8 €"

#### Scenario: Free event
- **WHEN** an event's lowest and highest price are both 0
- **THEN** its card shows "Безплатно"

### Requirement: Missing details are never guessed
When an event's ages, area or price are not known, its card SHALL say that this detail is not stated. The site SHALL NOT fill in a value or show the event as free.

#### Scenario: Nothing but title and time
- **GIVEN** an event with no ages, area or price
- **WHEN** a visitor sees its card
- **THEN** the card shows "възраст: не е посочена", "район: не е посочен" and "цена: не е посочена"

### Requirement: Failure to load events is visible
When events can't be loaded, or loading takes longer than 3 seconds, the home page SHALL answer with status 503 and a Bulgarian message asking the visitor to try again. It SHALL NOT show an empty list. Every failure to load events SHALL be logged with its cause and a request ID, without personal data.

#### Scenario: Database can't be reached
- **WHEN** a visitor opens the home page while the database can't be reached
- **THEN** the answer has status 503 and an error message, and does not say that there are no events

#### Scenario: Database never replies
- **WHEN** a visitor opens the home page and the database accepts the request but never answers
- **THEN** the error page arrives after about 3 seconds

#### Scenario: Failure is logged
- **WHEN** loading events fails, for the first cards or for more
- **THEN** one structured log entry holds the cause and the request ID

### Requirement: Card opens the event
Each card SHALL lead to its event's page with one link, named by the event's title, and tapping anywhere on the card SHALL follow it. It SHALL work without scripts. While the page is loading, the visitor SHALL see that something is happening.

#### Scenario: Opening an event
- **WHEN** a visitor taps a card's picture, title or details
- **THEN** that event's page opens

#### Scenario: Cards of one event on two days
- **GIVEN** an event with a card on Friday and one on Saturday
- **WHEN** a visitor opens either of them
- **THEN** the same page opens, at the same address

#### Scenario: Screen reader
- **WHEN** a visitor using a screen reader opens an event from the list
- **THEN** the reader goes on from the event's title

### Requirement: Returning from an event keeps the place
When a visitor returns from an event to a list that is at most one hour old, the list SHALL have the same cards as before and be at the same place, without loading them again. This SHALL hold for the browser's own way back and for the event page's link to the list.

#### Scenario: Back to a long list
- **GIVEN** a visitor has scrolled until 75 cards are shown and opened card 60
- **WHEN** they go back
- **THEN** 75 cards are shown, card 60 is on the screen, and the keyboard focus is on it

#### Scenario: Scrolling on after returning
- **GIVEN** a visitor has returned to a list of 50 cards, and there are more
- **WHEN** they scroll to the end
- **THEN** the next cards are added, and none is skipped or shown twice

#### Scenario: Back without a connection
- **GIVEN** a visitor opened an event and then lost the connection
- **WHEN** they go back within the hour
- **THEN** the list is shown as before

#### Scenario: Event opened from a shared link
- **GIVEN** a visitor came straight to an event page
- **WHEN** they follow its link to the list
- **THEN** the list opens from the start

### Requirement: An old list is refreshed on return
When a visitor returns to a list made more than one hour earlier, from another tab, another app, a sleeping device or another page, the site SHALL load it again and show it from the start. The old cards SHALL stay until the new ones arrive. A list that nobody returns to SHALL NOT be refreshed by itself. The refresh SHALL be announced to screen readers.

#### Scenario: List left open overnight
- **GIVEN** a list opened yesterday evening with an event that has since ended
- **WHEN** the visitor returns to it in the morning
- **THEN** that event is gone, the next events are shown from the start, and scrolling loads more of the new list

#### Scenario: Short absence
- **GIVEN** a list opened 10 minutes ago
- **WHEN** the visitor returns from another app
- **THEN** nothing is loaded and the place is kept

#### Scenario: Old list behind an event page
- **GIVEN** a list opened more than one hour ago and an event opened from it
- **WHEN** the visitor goes back
- **THEN** a new list is shown from the start

### Requirement: Failed refresh keeps the list and says so
When an old list can't be refreshed, or no answer comes within 10 seconds, its cards SHALL stay. A notice that stays on the screen SHALL say that the list may be out of date and offer to try again. It SHALL be announced to screen readers.

#### Scenario: No connection on return
- **GIVEN** a list opened yesterday
- **WHEN** the visitor returns to it without a connection
- **THEN** the cards stay, with the notice and a way to try again

#### Scenario: Trying again
- **GIVEN** the notice is shown
- **WHEN** the visitor tries again and it works
- **THEN** the new list is shown from the start and the notice is gone

### Requirement: Collected events that weren't checked for long are marked, then left out
The card of a collected event whose last check at its source was more than 3 days ago SHALL say in words since which Sofia day it wasn't checked. When the last check was more than 10 days ago, the event is out of date and SHALL NOT be in the list, with or without filters. This SHALL NOT depend on any scheduled job. Events without a source SHALL NOT be marked or left out for this reason.

#### Scenario: Checked yesterday
- **WHEN** an event was last checked yesterday
- **THEN** its card says nothing about a check

#### Scenario: Not checked for four days
- **GIVEN** an event that was last checked on 19 December
- **WHEN** a visitor opens the home page on 23 December, after the hour of that check
- **THEN** the event is in its usual place, and its card says that it wasn't checked since 19 December

#### Scenario: Not checked for eleven days
- **WHEN** an event was last checked 11 days ago
- **THEN** it isn't in the list, nor in a filtered one

#### Scenario: Source works again
- **GIVEN** events that left the list because their source was quiet
- **WHEN** a collection succeeds and finds them
- **THEN** they are in the list again, without a mark

#### Scenario: Event that wasn't collected
- **WHEN** an event that a person sent was published a month ago and is still to come
- **THEN** it is in the list without a mark

### Requirement: The same event is listed once
When two events from different origins have the same title, start at the same moment and are at the same address, the list SHALL show that performance once. An origin is a source, or the form. Capitals, punctuation and spaces SHALL NOT make a difference. If an address isn't stated, the same venue counts instead. A collected event SHALL be preferred to a sent one, and otherwise the one that came first. When it isn't certain that two events are the same, both SHALL be shown.

#### Scenario: Two sources
- **GIVEN** two sources that both have „Лешникотрошачката“ on Sunday at 11:00 at the same address
- **WHEN** a parent opens the list
- **THEN** Sunday has one card for it

#### Scenario: Sent and collected
- **GIVEN** a published event that somebody sent, which a source also has
- **WHEN** a parent opens the list
- **THEN** only the collected one is there

#### Scenario: Another place
- **GIVEN** two shows with the same title at the same time at different addresses
- **WHEN** a parent opens the list
- **THEN** both are there

#### Scenario: More dates in one of them
- **GIVEN** an event that a source has on Saturday and Sunday, and a sender only on Sunday and Monday
- **WHEN** a parent opens the list
- **THEN** there is one card on each of the three days

#### Scenario: The preferred one isn't shown
- **GIVEN** a repeated event whose preferred version is hidden, from a source that is off, or wasn't checked for more than 10 days
- **WHEN** a parent opens the list
- **THEN** the other version is there

#### Scenario: Address of the other version
- **WHEN** a visitor opens the address of the version that isn't listed
- **THEN** its page works as before

### Requirement: Cancelled events aren't listed
A cancelled event SHALL NOT be in the list, in filtered lists or in the file for search engines. When its cancelling is taken back, it SHALL be listed again.

#### Scenario: Cancelled today
- **WHEN** an organiser cancels an event and a parent then opens the list
- **THEN** the event isn't there

### Requirement: Home page opens with what it is for
The home page SHALL open with the site's name, the headline „Къде с децата?“, a link to the form for sending events and a drawn scene. The scene is decoration and SHALL NOT be read out by screen readers. It SHALL leave room for the first event on a phone's first screen.

#### Scenario: First screen of a phone
- **GIVEN** upcoming events and no chosen filters
- **WHEN** a parent opens the home page on a screen of 390 by 844 pixels
- **THEN** the site's name, the headline, the link to the form, the first day and the picture of the first card are on the screen without scrolling

#### Scenario: Screen reader
- **WHEN** a visitor using a screen reader opens the home page
- **THEN** the main heading is „Детски събития в София“, and the scene isn't mentioned

#### Scenario: No events
- **WHEN** no event can be listed, with or without filters
- **THEN** the opening is there as before, with the message below it

### Requirement: Each day starts with a calendar page
The heading of each day SHALL look like a page of a tear-off calendar, with the weekday, the day of the month and the month as text, plus the year when it is not the current one. Screen readers SHALL read it as one heading.

#### Scenario: Day this year
- **WHEN** a day in the list is Friday 25 December of the current year
- **THEN** its calendar page shows "Петък", "25" and "декември", and is read as „Петък, 25 декември“

#### Scenario: Day next year
- **GIVEN** the list is opened in December 2026
- **WHEN** a day in it is 6 January 2027
- **THEN** its calendar page also shows the year 2027

### Requirement: Cards use the width of the screen
Cards SHALL be one under another on a phone and up to three in a row on a wide screen. Their order, also for screen readers and the keyboard, SHALL stay the order of the list, row by row.

#### Scenario: Phone
- **WHEN** the list is shown on a screen 390 pixels wide
- **THEN** each card has a row of its own

#### Scenario: Desktop
- **WHEN** a day with four events is shown on a screen 1280 pixels wide
- **THEN** the first three cards are in one row from left to right, and the fourth below them

#### Scenario: Long title on a narrow phone
- **WHEN** a card with a very long word in its title is shown on a screen 320 pixels wide
- **THEN** the title breaks inside the card and nothing scrolls sideways

### Requirement: Colours of cards and days are decoration
The colours of cards and of the backgrounds of days SHALL rotate and SHALL NOT mean anything. Two neighbouring days SHALL have different backgrounds, and a card another colour than the one before it. A card SHALL keep its colour while more events are loaded.

#### Scenario: Day full of theatre
- **GIVEN** a day with four events, all theatre
- **WHEN** a visitor sees that day
- **THEN** no card has the same colour as the one before it

#### Scenario: More cards on the same day
- **GIVEN** a day whose cards are split between two loads
- **WHEN** the second load arrives
- **THEN** the cards already shown keep their colours, and so does the day

### Requirement: An event keeps its drawing
Each category SHALL have several drawings of the site's own. An event SHALL have the same one of them on each of its cards and on its page, at every visit.

#### Scenario: From the card to the page
- **WHEN** a parent opens an event from its card
- **THEN** its page has the same drawing as the card

#### Scenario: Two days
- **GIVEN** an event with a card on Friday and one on Saturday
- **WHEN** a visitor sees both
- **THEN** both have the same drawing

#### Scenario: Drawing can't be loaded
- **WHEN** a drawing can't be loaded
- **THEN** the card keeps its size, and all its details can be read
