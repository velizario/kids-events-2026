## ADDED Requirements

### Requirement: Notice covers blocked senders
Where the admin can block a sender, the notice SHALL say that the address and the day of the block are kept, why, for how long at most, that deleting the account doesn't end the block, and how to object.

#### Scenario: Site with accounts
- **WHEN** organisers can sign in and a visitor opens the notice
- **THEN** it describes blocked senders

#### Scenario: Site without accounts
- **WHEN** organisers can't sign in
- **THEN** the notice says nothing about blocking
