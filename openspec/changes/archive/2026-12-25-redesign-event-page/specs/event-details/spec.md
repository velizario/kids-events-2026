# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
