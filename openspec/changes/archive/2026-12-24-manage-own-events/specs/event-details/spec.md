## ADDED Requirements

### Requirement: Page of a cancelled event says so
The page of a cancelled event SHALL stay at its address and say before everything else that the event is cancelled, also in its title and in shared links. It SHALL still show the dates, so that parents recognise it, and the link to the organiser. It SHALL NOT offer calendar files, and requests for them SHALL answer with status 404.

#### Scenario: Parent opens a saved link
- **WHEN** a parent opens the page of a cancelled event
- **THEN** it says that the event is cancelled, and offers no calendar file

#### Scenario: Search engine reads it
- **WHEN** a search engine reads the page
- **THEN** its data for search engines says that the event is cancelled
