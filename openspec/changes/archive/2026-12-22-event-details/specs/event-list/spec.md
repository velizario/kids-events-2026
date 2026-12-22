# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
