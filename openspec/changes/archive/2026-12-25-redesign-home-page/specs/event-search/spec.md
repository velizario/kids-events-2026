# Spec Delta

## ADDED Requirements

### Requirement: Shortcuts choose common filters
The home page SHALL offer three links beside the filters, open to every visitor: „Събота и неделя“, „Безплатни“ and „Сутрин“. Each SHALL open the list with exactly that filter, in place of those chosen before, starting from the top. They SHALL work without scripts. Screen readers SHALL be told that the list changed.

#### Scenario: Weekend
- **WHEN** a parent follows „Събота и неделя“
- **THEN** the list has only events on Saturdays and Sundays, and its address is that of the same choice in the filters

#### Scenario: Free events
- **GIVEN** a free event, one for 8 euro and one whose price isn't known
- **WHEN** a parent follows „Безплатни“
- **THEN** the free one is listed, the one for 8 euro isn't, and the third is among those that may not match

#### Scenario: Other filters were chosen
- **GIVEN** a list filtered by age 5
- **WHEN** a parent follows „Сутрин“
- **THEN** only the morning is chosen, and the page says so

#### Scenario: Back, reload and a lost connection
- **WHEN** a parent who followed a shortcut goes back, reloads the page or loses the connection
- **THEN** the same happens as after choosing that filter in the panel

### Requirement: The chosen shortcut is marked
When exactly the filter of a shortcut is chosen, that shortcut SHALL be marked, also for screen readers and not by colour alone. With any other choice none SHALL be marked.

#### Scenario: Chosen in the panel
- **WHEN** a parent chooses only Saturday and Sunday in the filters
- **THEN** „Събота и неделя“ is marked

#### Scenario: One more filter
- **WHEN** a parent has chosen Saturday, Sunday and the age 5
- **THEN** no shortcut is marked

#### Scenario: Narrow phone
- **WHEN** the filters and shortcuts are shown on a screen 320 pixels wide
- **THEN** each can be read, is at least 44 pixels high, and nothing scrolls sideways
