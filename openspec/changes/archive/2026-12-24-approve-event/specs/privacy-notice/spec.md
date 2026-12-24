# Spec Delta

## MODIFIED Requirements

### Requirement: Notice says what happens to the sender's data
The notice SHALL name who is responsible and how to reach them, which data the form collects, which of it becomes public, why it is used and on what legal basis, who processes it, where it is stored, that data may leave the EU, and when it is deleted.

#### Scenario: Sender reads the notice
- **WHEN** someone wants to know what happens to their email
- **THEN** the notice says that it isn't published, is used only to check the event, to contact them about it, to tell them the result and to recognise a repeat, and is deleted at most 31 days after the event's last date, together with any emails exchanged about it

#### Scenario: Who delivers the emails
- **WHEN** a sender reads who processes their data
- **THEN** the notice names Resend, says that it keeps emails in the United States for up to 30 days, and says what they hold

#### Scenario: Responsible person
- **WHEN** a visitor looks for whom to contact
- **THEN** the notice names a person or company and an email address
