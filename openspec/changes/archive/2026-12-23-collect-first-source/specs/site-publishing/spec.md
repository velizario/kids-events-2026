# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: Trial version says that its events are made up
**Reason**: The events are real from this version on, so the notice would be wrong.
**Migration**: None. The site still isn't listed by search engines, and its address stays secret.

### Requirement: Deployment renews the sample events
**Reason**: The online site no longer holds made-up events.
**Migration**: Developers renew them locally with the command in `README.md`.
