-- Where a collected event comes from. Empty for an event typed in by hand.
-- Public like the whole table; nothing here is private.
alter table public.events
  add column source text,
  -- What the source itself calls the event, so that collecting again finds it.
  add column source_key text,
  -- When the source last had the event.
  add column checked_at timestamptz,
  add constraint events_origin_complete
    check (num_nulls(source, source_key, checked_at) in (0, 3)),
  add constraint events_source_not_blank check (source ~ '\S'),
  add constraint events_source_key_not_blank check (source_key ~ '\S'),
  add constraint events_one_per_source_key unique (source, source_key);
