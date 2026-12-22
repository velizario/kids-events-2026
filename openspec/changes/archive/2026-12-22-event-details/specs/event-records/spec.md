# Spec Delta

## ADDED Requirements

### Requirement: Events hold what a parent needs to go there
The system SHALL store, when known, an event's description, place, address, organiser's public name and organiser's link. Each MAY be missing without the others. They SHALL be readable and changeable by the same people as the rest of the event.

#### Scenario: Complete event
- **WHEN** a published event is stored with all five details
- **THEN** a visitor and a signed-in user can read them

#### Scenario: Existing events
- **WHEN** the new details are introduced
- **THEN** events that are already stored stay as they are, with the new details empty

#### Scenario: Unpublished event
- **WHEN** a visitor or a signed-in user asks for the details of an unpublished event
- **THEN** nothing is returned

#### Scenario: Visitor or signed-in user tries to change the details
- **WHEN** a visitor or a signed-in user tries to change one of the five details
- **THEN** the request is refused and the stored event stays the same

### Requirement: Invalid details are refused
The database SHALL refuse a description, place, address or organiser that is blank, and an organiser's link that is not a web address starting with `http://` or `https://`, whoever sends it.

#### Scenario: Blank detail
- **WHEN** an event is stored with a description, place, address or organiser that is empty or only spaces
- **THEN** it is refused

#### Scenario: Unsafe or broken link
- **WHEN** an event is stored with the organiser's link `javascript:alert(1)`, `www.example.org`, an empty text, or a web address with a space in it
- **THEN** it is refused
