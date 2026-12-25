# Spec Delta

## ADDED Requirements

### Requirement: Reasons for a report are all in view
The form for a report SHALL show all reasons at once, and one tap or key SHALL choose one. None SHALL be chosen beforehand. The choice SHALL be marked with a star that the form explains, and screen readers SHALL hear that it is required.

#### Scenario: Choosing a reason
- **WHEN** a visitor opens the form and chooses a reason, with or without scripts
- **THEN** only that one is chosen, and the report is stored with it

#### Scenario: No reason chosen
- **WHEN** the form is sent without a reason
- **THEN** the page explains it at the reasons, the focus is there, and the text is kept

#### Scenario: Back, reload or a lost connection
- **WHEN** a visitor leaves the form before sending it and opens it anew, or reloads the page after sending
- **THEN** nothing is stored by that
