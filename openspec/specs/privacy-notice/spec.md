# privacy-notice Specification

## Purpose

Tells people in plain Bulgarian which personal data the site keeps about them, why and for how long, and how to use their rights.

## Requirements

### Requirement: Privacy notice is public
The site SHALL have a privacy notice in Bulgarian at a permanent address, open to everyone and readable without scripts. It SHALL say when it was last changed.

#### Scenario: Reading the notice
- **WHEN** a visitor without an account opens the notice
- **THEN** they can read all of it, with the date of its last change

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

### Requirement: Notice explains people's rights
The notice SHALL say that people can ask to see, correct or delete their data, limit or object to its use, and complain to the Bulgarian Commission for Personal Data Protection.

#### Scenario: Asking for deletion
- **WHEN** a sender wants their email deleted earlier
- **THEN** the notice says that they can ask for it, and where to write

### Requirement: Notice covers the technical data of a visit
The notice SHALL say that the hosting provider processes technical data, such as the IP address, to deliver and protect the site, that the site uses no tracking cookies and only one necessary cookie for those who sign in, that it collects no data about children, and what happens with an age chosen in the filters.

#### Scenario: Parent reads the notice
- **WHEN** a parent who only browses reads the notice
- **THEN** they learn which technical data is processed, that no tracking cookies are used, and that an age chosen in the filters isn't kept

### Requirement: Notice covers accounts
If the site has accounts, the notice SHALL say what an account keeps, why and on what legal basis, that signing in sets one necessary cookie, who delivers the code, how to delete the account and what stays then, and when unused accounts are deleted.

#### Scenario: Organiser reads the notice
- **WHEN** an organiser wants to know what signing in does with their data
- **THEN** the notice says that only the address and the times of sign-in are kept, for at most 24 months after the last visit, and that they can delete the account themselves

### Requirement: Notice covers blocked senders
Where the admin can block a sender, the notice SHALL say that the address and the day of the block are kept, why, for how long at most, that deleting the account doesn't end the block, and how to object.

#### Scenario: Site with accounts
- **WHEN** organisers can sign in and a visitor opens the notice
- **THEN** it describes blocked senders

#### Scenario: Site without accounts
- **WHEN** organisers can't sign in
- **THEN** the notice says nothing about blocking

### Requirement: Notice covers reports and counting
The notice SHALL say that a report holds only the choice, the text and its time, who gets it and when it is deleted, and that the site counts visits, views and clicks to organisers as totals for each day, without cookies and without anything about the visitor.

#### Scenario: Visitor reads about a report
- **WHEN** someone who reported a mistake reads the notice
- **THEN** it says that the report is deleted once it is handled and at most after 90 days, and that the email about it is deleted in the same time

#### Scenario: Parent reads about counting
- **WHEN** a parent reads what happens while they browse
- **THEN** the notice says what is counted and that they can't be recognised from it
