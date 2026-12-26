# Spec Delta

## ADDED Requirements

### Requirement: Other sites can't show the site in a frame
Every answer of the site, whatever its status and including redirects and script, style and picture files, SHALL tell the browser not to show it in a frame, on any site, and not to guess its type. This SHALL hold for every visitor, signed in or not, and whether or not the site is listed.

#### Scenario: Pages and data
- **WHEN** a page, a calendar file, more events for the list, the health check or an unknown address is requested
- **THEN** the answer forbids frames and guessing the type

#### Scenario: The site's own files
- **WHEN** one of the site's script or style files or its icon is requested
- **THEN** the answer forbids frames and guessing the type

#### Scenario: Address without encryption
- **WHEN** the site is opened with `http://`
- **THEN** the answer that leads to HTTPS also forbids both
