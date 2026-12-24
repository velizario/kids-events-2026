# Spec Delta

## ADDED Requirements

### Requirement: Email settings are optional but complete
A deployment SHALL accept either none of the email settings or all of them. With none it SHALL publish the site without email and say so. With only some, or an invalid one, it SHALL fail before anything online changes, and name the setting without showing its value.

#### Scenario: No email settings
- **WHEN** a deployment runs without any email setting
- **THEN** the site is published, and the log says that it sends no emails

#### Scenario: Some are missing
- **WHEN** one of the email settings is missing
- **THEN** the deployment fails before anything online changes, and names it

#### Scenario: All are there
- **WHEN** a deployment runs with all email settings
- **THEN** the published site can send emails and decide on sent events, and the log shows none of the values

#### Scenario: Site's key was changed
- **WHEN** the site's key is replaced and a deployment runs
- **THEN** the database accepts only the new key, and links in older emails stop working
