# site-publishing Specification

## Purpose

Defines how the site gets online, who can find it there, and what it tells visitors, search engines and other sites about itself while it is a trial version.

## Requirements

### Requirement: Site is online at an address that can't be guessed
The site SHALL be online only over HTTPS, at one address that contains at least 16 random characters. Anyone who has the address SHALL be able to use the site without an account. The address SHALL NOT be written in the repository or shown in the deployment's log. There SHALL be no second address for the site or its earlier versions.

#### Scenario: Visitor with the address
- **WHEN** someone opens the address on a phone
- **THEN** the home page opens without asking for a login

#### Scenario: Address that could be guessed
- **WHEN** a deployment is started with an address that isn't HTTPS or has no random part of at least 16 characters
- **THEN** it is refused before anything online changes
- **AND** the message doesn't repeat the address

### Requirement: Search engines don't list the site
Every answer of the site, whatever its status and including script, style and picture files, SHALL tell search engines not to list it and not to follow its links. The site SHALL NOT forbid them to read its pages, because they would then not see this.

#### Scenario: Pages and data
- **WHEN** the home page, an event page, a calendar file, more events for the list or the health check is requested
- **THEN** the answer says that it must not be listed

#### Scenario: Error page
- **WHEN** an unknown address is requested, or the database can't be reached
- **THEN** the 404 or 503 answer also says that it must not be listed

#### Scenario: The site's own files
- **WHEN** one of the site's script or style files or its icon is requested
- **THEN** the answer says that it must not be listed

### Requirement: Other sites don't learn the address
When a visitor follows a link from the site to another site, the browser SHALL be told not to pass on any part of the site's address.

#### Scenario: Link to the organiser
- **WHEN** a visitor follows an event's link to its organiser or to directions
- **THEN** the other site is not told where the visitor came from

### Requirement: Browsers keep the site's files
Script and style files whose name changes with their content SHALL be allowed to stay in the visitor's browser for a year without asking again. Pages, event data and calendar files SHALL NOT get this permission.

#### Scenario: Script file
- **WHEN** a browser gets one of these files
- **THEN** the answer lets it keep the file for a year

#### Scenario: Page
- **WHEN** a browser gets a page
- **THEN** the answer doesn't let it keep the page for later visits

### Requirement: Only checked code from main goes online
A deployment SHALL start when `main` changes or when someone with write access to the repository starts it by hand for `main`. It SHALL go on only after all tests of the site, its database and its behaviour in a browser have passed for that same code. A pull request or another branch SHALL NOT start one.

#### Scenario: Merged change
- **WHEN** a pull request is merged and all checks pass
- **THEN** its code goes online without further action

#### Scenario: Failed check
- **WHEN** one of the checks fails
- **THEN** nothing online changes

#### Scenario: Pull request
- **WHEN** a pull request is opened or updated
- **THEN** its checks run and nothing is deployed

#### Scenario: Two merges close together
- **WHEN** a second change is merged while a deployment is running
- **THEN** the running one finishes, and only then the newer one changes anything online

### Requirement: Deployment updates the database before the site
A deployment SHALL first apply the database changes that are still missing, and then publish the site. When a step fails, the later ones SHALL NOT run, so the previous version of the site stays online. The failure SHALL be visible to the owner, and the log SHALL NOT contain secrets.

#### Scenario: Nothing new for the database
- **WHEN** a deployment runs and the online database already has every change
- **THEN** no change is applied a second time and the site is published

#### Scenario: Database change fails
- **WHEN** a database change can't be applied
- **THEN** the previous version of the site stays online and the deployment is marked as failed

#### Scenario: Missing setting
- **WHEN** a value that the deployment needs isn't set
- **THEN** the deployment fails before anything online changes, and names the missing setting without showing any value

### Requirement: Deployment checks the site that is online
After publishing, the deployment SHALL check the online site: that it reaches its database, shows events or says that there are none, isn't listed by search engines, doesn't pass on its address and lets browsers keep its files. When something is wrong, the deployment SHALL be marked as failed and say what is wrong.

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
- **WHEN** an answer of the published site doesn't tell search engines not to list it
- **THEN** the deployment is marked as failed and names the kind of answer

### Requirement: Made-up events are only for development
The online site SHALL NOT hold made-up events, and a deployment SHALL NOT load any. They SHALL stay available for local development.

#### Scenario: First deployment without samples
- **GIVEN** the online database holds the made-up events
- **WHEN** this version is deployed
- **THEN** they are gone, and every other event is unchanged

#### Scenario: Address of a made-up event
- **WHEN** someone opens the old address of a made-up event
- **THEN** they get the page for an event that doesn't exist

#### Scenario: Local development
- **WHEN** a developer rebuilds the local database
- **THEN** it holds the made-up events

### Requirement: Email settings are optional but complete
A deployment SHALL accept either none of the email settings or all of them. With none it SHALL publish the site without email and say so. With only some, or an invalid one, it SHALL fail before anything online changes, and name the setting without showing its value.

#### Scenario: No email settings
- **WHEN** a deployment runs without any email setting
- **THEN** the site is published, and the log says that it sends no emails

#### Scenario: Some are missing
- **WHEN** one of the email settings is missing
- **THEN** the deployment fails before anything online changes, and names it

#### Scenario: All are there
- **WHEN** a deployment runs with all email settings
- **THEN** the published site can send emails and decide on sent events, and the log shows none of the values

#### Scenario: Site's key was changed
- **WHEN** the site's key is replaced and a deployment runs
- **THEN** the database accepts only the new key, and links in older emails stop working
