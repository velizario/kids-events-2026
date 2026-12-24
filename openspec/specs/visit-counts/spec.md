# visit-counts Specification

## Purpose

Tells the owner how many people come and follow the links to organisers, without knowing anything about them.

## Requirements

### Requirement: Site counts without knowing visitors
The site SHALL count, for each day in Sofia, the views of the list and of event pages, the visits that began, and the clicks on links to organisers. It SHALL store only these totals: no address, device, page, cookie or other sign of a visitor. A visit begins when a page is opened from outside the site.

#### Scenario: Parent opens an event
- **WHEN** a parent comes from a search engine to the list, opens an event and follows the link to its organiser
- **THEN** that day has one more visit, two more views and one more click

#### Scenario: What is stored
- **WHEN** the owner looks at the stored counts
- **THEN** there are only a day, what was counted and a number

### Requirement: Only people are counted, as far as the site can tell
Programs that say in their name that they are robots, pages that a browser loads in advance and error pages SHALL NOT be counted.

#### Scenario: Search engine reads the site
- **WHEN** a search engine's robot reads a page
- **THEN** nothing is counted

### Requirement: Counting never disturbs a visitor
Counting SHALL NOT delay a page or a link, and a failure SHALL NOT be shown to the visitor. The link to the organiser SHALL work without scripts, in which case the click isn't counted.

#### Scenario: Counting fails
- **WHEN** the database can't be reached while a click is counted
- **THEN** the organiser's page opens as usual

### Requirement: Only the admin sees the counts
The admin's page SHALL show visits, views and clicks to organisers for the last 7 and the last 30 days, and how many clicks there were for each 100 visits. Nobody else SHALL be able to read the counts.

#### Scenario: Admin looks
- **WHEN** the admin opens the first page
- **THEN** it shows the numbers for both periods

#### Scenario: No visits yet
- **WHEN** nothing was counted
- **THEN** the page shows zeros and no share

#### Scenario: Someone else
- **WHEN** a visitor or an organiser who isn't the admin asks for the counts
- **THEN** they are refused
