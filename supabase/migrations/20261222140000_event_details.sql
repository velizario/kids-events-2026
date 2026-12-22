-- What a parent needs to go to an event. All optional, and events already
-- stored get them empty.
-- The right to read is on the whole table, so these columns are public, and so
-- is any column added later. Private data, such as a submitter's contact
-- details, needs a table of its own.
alter table public.events
  add column description text,
  add column venue text,
  add column address text,
  -- The organiser's public name.
  add column organiser text,
  add column organiser_url text,
  add constraint events_description_not_blank check (description ~ '\S'),
  add constraint events_venue_not_blank check (venue ~ '\S'),
  add constraint events_address_not_blank check (address ~ '\S'),
  add constraint events_organiser_not_blank check (organiser ~ '\S'),
  -- The page links to it, so `javascript:` and half an address are refused.
  add constraint events_organiser_url_web_address
    check (organiser_url ~ '^https?://\S+$');
