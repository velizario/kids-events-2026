# site-appearance Specification

## Purpose
Describes what all pages of the site share in their look, so that every page is recognisable, readable for everyone and private for its visitors.

## Requirements
### Requirement: Every page leads home
Every page SHALL show the site's name at its top. On every page except the home page the name SHALL be a link to the home page, open to every visitor and working without scripts.

#### Scenario: From a shared event
- **GIVEN** a parent who opened an event from a link that a friend sent
- **WHEN** they follow the site's name
- **THEN** the home page opens

#### Scenario: Page that doesn't exist
- **WHEN** a visitor opens an address that the site doesn't have, or a page that can't be shown
- **THEN** the error page has the site's name with the link too

#### Scenario: Home page
- **WHEN** a visitor opens the home page
- **THEN** the site's name is its main heading and not a link

### Requirement: Fonts come from the site itself
The site SHALL serve its fonts itself, so that opening a page tells no other company about the visitor. Text SHALL be readable before the fonts arrive and when they never do.

#### Scenario: No other site is contacted
- **WHEN** a visitor opens the home page or an event's page
- **THEN** the browser asks no other site for fonts, styles or pictures

#### Scenario: Fonts don't arrive
- **WHEN** the fonts can't be loaded
- **THEN** all text is shown in a font of the device

### Requirement: Text is readable on every background
Text SHALL have a contrast of at least 4.5 to 1 with its background, and large text and the outline of the focus at least 3 to 1, on every colour that the site uses for cards, days, buttons and pages.

#### Scenario: Every card and day colour
- **WHEN** a card or a day is shown in any of its colours
- **THEN** its text reaches the required contrast

### Requirement: Pages fit narrow phones
Every page SHALL fit a screen 320 pixels wide without scrolling sideways, header included.

#### Scenario: Header on a narrow phone
- **WHEN** a page is shown on a screen 320 pixels wide
- **THEN** the header is whole and nothing scrolls sideways
