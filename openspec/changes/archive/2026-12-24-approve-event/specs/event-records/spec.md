# Spec Delta

## MODIFIED Requirements

### Requirement: The public can't change events
Visitors and signed-in users SHALL NOT be able to add, change or delete events or performances through the public database interface, except that a visitor can send a new event for approval as `event-submission` describes. Such an event is always unpublished. Only the database administrator can make any other change, the collection job for the events it collects, and the site with its own secret key, which can only publish a sent event as `event-approval` describes.

#### Scenario: Visitor tries to change events
- **WHEN** a visitor tries to add, change or delete an event or a performance
- **THEN** the request is refused and the stored records stay the same

#### Scenario: Signed-in user tries to change events
- **WHEN** a signed-in user tries to add, change or delete an event or a performance
- **THEN** the request is refused and the stored records stay the same

#### Scenario: Visitor tries to change a sent event
- **WHEN** a visitor sends an event and then tries to publish, change or delete it
- **THEN** the request is refused and the event stays unpublished

#### Scenario: Site's key goes beyond its task
- **WHEN** the site's key is used to decide on a collected event or one typed in by hand
- **THEN** nothing changes
