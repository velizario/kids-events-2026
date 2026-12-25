# Spec Delta

## ADDED Requirements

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
