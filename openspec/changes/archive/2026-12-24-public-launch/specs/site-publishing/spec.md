## MODIFIED Requirements

### Requirement: Site is online at an address that can't be guessed
The site SHALL be online only over HTTPS, at one address, and anyone who has it SHALL be able to use the site without an account. While the site isn't listed, the address SHALL contain at least 16 random characters. A listed site MAY have a simple address or its own domain. The address SHALL NOT be written in the repository or shown in the deployment's log. There SHALL be no second address for the site or its earlier versions.

#### Scenario: Visitor with the address
- **WHEN** someone opens the address on a phone
- **THEN** the home page opens without asking for a login

#### Scenario: Address that could be guessed
- **WHEN** a deployment of a site that isn't listed is started with an address that isn't HTTPS or has no random part of at least 16 characters
- **THEN** it is refused before anything online changes
- **AND** the message doesn't repeat the address

#### Scenario: Address without encryption
- **WHEN** someone opens the site with `http://`, also on an own domain
- **THEN** they are led to the same address with HTTPS, and nothing else is answered

#### Scenario: Own domain
- **WHEN** a deployment of a listed site is started with an address like `https://example.org`
- **THEN** the site is published at that domain only

### Requirement: Search engines don't list the site
Unless listing is switched on, every answer of the site, whatever its status and including script, style and picture files, SHALL tell search engines not to list it and not to follow its links. The site SHALL NOT forbid them to read its pages, because they would then not see this.

#### Scenario: Pages and data
- **WHEN** listing is off and the home page, an event page, a calendar file, more events for the list or the health check is requested
- **THEN** the answer says that it must not be listed

#### Scenario: Error page
- **WHEN** an unknown address is requested, or the database can't be reached
- **THEN** the 404 or 503 answer also says that it must not be listed

#### Scenario: The site's own files
- **WHEN** one of the site's script or style files or its icon is requested
- **THEN** the answer says that it must not be listed

### Requirement: Other sites don't learn the address
While the site isn't listed, the browser SHALL be told not to pass on any part of the site's address when a visitor follows a link to another site. On a listed site it MAY pass on the site's name, but never the page or a filter.

#### Scenario: Link to the organiser
- **WHEN** listing is off and a visitor follows an event's link to its organiser or to directions
- **THEN** the other site is not told where the visitor came from

#### Scenario: Listed site
- **WHEN** listing is on and a visitor follows a link to an organiser
- **THEN** the organiser's site can see that the visitor came from this site, but not from which page

### Requirement: Deployment checks the site that is online
After publishing, the deployment SHALL check the online site: that it reaches its database, shows events or says that there are none, is listed or not as its setting says, doesn't pass on more of its address than allowed and lets browsers keep its files. When something is wrong, the deployment SHALL be marked as failed and say what is wrong.

#### Scenario: Working site
- **WHEN** the site is published and everything is as it should be
- **THEN** the deployment is marked as successful

#### Scenario: No upcoming events
- **WHEN** the published site has no upcoming events and its list says so
- **THEN** the deployment is marked as successful

#### Scenario: Site can't reach its database
- **WHEN** the published site can't reach its database
- **THEN** the deployment is marked as failed and says so

#### Scenario: Protection is missing
- **WHEN** listing is off and an answer of the published site doesn't tell search engines not to list it
- **THEN** the deployment is marked as failed and names the kind of answer

#### Scenario: Listing doesn't work
- **WHEN** listing is on and the home page still says that it must not be listed, or the list of events for search engines is missing
- **THEN** the deployment is marked as failed and says so

## ADDED Requirements

### Requirement: Owner decides when the site is listed
Listing SHALL be off unless a setting switches it on. A deployment that switches it on without the email settings SHALL be refused before anything online changes, because reports couldn't reach the admin.

#### Scenario: Nothing set
- **WHEN** a deployment runs without the setting
- **THEN** the site isn't listed, and the log says so

#### Scenario: Listed without emails
- **WHEN** listing is on and there are no email settings
- **THEN** the deployment fails before anything online changes, and says why

### Requirement: Listed site offers only its public pages
On a listed site, search engines SHALL be allowed to list the home page, pages of public events, the form for sending events, the terms and the privacy notice. Every other answer SHALL still say that it must not be listed: filtered lists, errors, data, sign-in, accounts, the admin's pages, reports and pages for deciding on an event. Each listed page SHALL name one fixed address without filters or tracking parameters.

#### Scenario: Event page
- **WHEN** listing is on and a public event's page is requested, also with a parameter that another site added
- **THEN** it may be listed, and names its address without the parameter

#### Scenario: Private pages
- **WHEN** listing is on and the sign-in page, an admin's page, a page for deciding on an event or an unknown address is requested
- **THEN** the answer says that it must not be listed

#### Scenario: Filtered list
- **WHEN** listing is on and the list is requested with an age
- **THEN** the answer says that it must not be listed

### Requirement: Search engines find every upcoming event
A listed site SHALL offer one file that names the addresses of its public pages and of all upcoming events that its list shows, and tell search engines where it is. A site that isn't listed SHALL NOT offer it.

#### Scenario: New event
- **WHEN** listing is on and an event became public
- **THEN** its address is in the file, and a hidden or past event's isn't

#### Scenario: Site isn't listed
- **WHEN** listing is off and the file is requested
- **THEN** the answer is that it doesn't exist

#### Scenario: Database can't be reached
- **WHEN** the file is requested while the database can't be reached
- **THEN** the answer is a temporary error, not an empty file

### Requirement: Event's facts are readable for machines
An event's page SHALL give its title, upcoming dates with times, place, organiser, price and description as structured data for search engines, and a title and a short description for shared links. A detail that isn't stated SHALL be left out, never guessed. Text that a sender typed SHALL NOT be able to change the page.

#### Scenario: Event with two dates
- **WHEN** an event has two upcoming dates
- **THEN** the structured data holds both, with their time zone

#### Scenario: No price
- **WHEN** an event's price isn't stated
- **THEN** the structured data has none, and doesn't say that it is free

#### Scenario: Harmful text
- **WHEN** a description contains `</script><script>`
- **THEN** no script runs and the structured data stays readable
