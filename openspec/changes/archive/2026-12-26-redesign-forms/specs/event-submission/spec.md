# Spec Delta

## ADDED Requirements

### Requirement: Form is divided into named parts
The form for sending an event SHALL be one page with a heading for each part: the event, its dates and times, where it is, for whom and at what price, and who organises it. The form for changing an event SHALL have the same parts.

#### Scenario: Finding a part
- **WHEN** a visitor opens the form, or an organiser opens the form for changing their own event
- **THEN** the five parts follow each other in this order, each with its own heading

#### Scenario: Somebody else's event
- **WHEN** a visitor who isn't signed in, or another organiser, opens the form for changing an event
- **THEN** they don't get the form, as before

### Requirement: Kinds of event are all in view
The form SHALL show all kinds of event at once, and one tap or key SHALL choose one. None SHALL be chosen beforehand.

#### Scenario: Choosing a kind
- **WHEN** a visitor chooses a kind and then another
- **THEN** only the last one is chosen, and the preview and the form after it keep it

#### Scenario: No kind chosen
- **WHEN** a visitor asks for the preview without choosing a kind
- **THEN** the form explains it at the choices, and the link in the list of mistakes leads to them

### Requirement: Kind can also be written
With scripts, the form SHALL also have a field in which a visitor can write a kind or pick it from a list. It and the buttons SHALL always show the same choice. Only the kinds that the site has SHALL be accepted.

#### Scenario: Writing a kind
- **WHEN** a visitor writes „театър“ or picks „Театър“ from the list
- **THEN** the button „Театър“ is chosen

#### Scenario: Tapping a button
- **WHEN** a visitor chooses a button after writing something else
- **THEN** the field shows the name of the chosen kind

#### Scenario: Kind that the site doesn't have
- **WHEN** a visitor writes „Цирк“ and leaves the field
- **THEN** no kind is chosen, what was written stays, and the form says to pick one from the list or „Друго“

#### Scenario: No scripts
- **WHEN** a visitor without scripts opens the form
- **THEN** only the buttons are there, and they are enough

### Requirement: Free switches the price off
„Безплатно“ SHALL NOT be ticked at first. With scripts, the price fields SHALL be greyed out and unusable while it is ticked, and usable again with their values when it isn't.

#### Scenario: Ticking free after a price
- **WHEN** a visitor writes a price and ticks „Безплатно“
- **THEN** the price fields can't be used, and the preview shows "Безплатно"

#### Scenario: Taking the tick back
- **WHEN** the visitor removes the tick before asking for the preview
- **THEN** the price they wrote is there and can be changed

#### Scenario: Price left alone
- **WHEN** a visitor neither ticks „Безплатно“ nor writes a price
- **THEN** the preview shows "Цена: не е посочена"

### Requirement: Confirmation leads on
The page after sending an event SHALL offer to send another event and to go to all events. It SHALL lead to the sender's own events only when the site has accounts.

#### Scenario: Sending another
- **WHEN** a visitor chooses on the confirmation page to send another event
- **THEN** the empty form opens

#### Scenario: Site without accounts
- **WHEN** a visitor sees the confirmation on a site without accounts
- **THEN** nothing on it leads to own events

## MODIFIED Requirements

### Requirement: Form works for everyone
The form, adding dates, the preview and sending SHALL work without scripts and with a keyboard. Each field SHALL have a name that screen readers read. Each required field SHALL have a star, which the form explains before the first field, and screen readers SHALL hear that it is required. Optional fields SHALL have no mark. Everything SHALL fit a screen 320 pixels wide.

#### Scenario: Required and optional
- **WHEN** a visitor opens the form
- **THEN** it says what the star means, every required field has it and is announced as required, and no other field is

#### Scenario: Second date
- **WHEN** a visitor adds a second date
- **THEN** its fields have no star, because an empty date doesn't count

#### Scenario: Without scripts
- **WHEN** a visitor without scripts adds a date, asks for the preview, goes back, and sends the event
- **THEN** each step works as with scripts

#### Scenario: Narrow phone
- **WHEN** the form with ten dates and all mistakes, or the preview, is shown on a screen 320 pixels wide
- **THEN** nothing scrolls sideways

#### Scenario: Leaving the page
- **WHEN** a visitor leaves the form and opens it again later
- **THEN** it is empty, because the site stores nothing that wasn't sent
