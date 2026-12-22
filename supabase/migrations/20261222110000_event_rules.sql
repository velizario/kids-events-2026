-- Refuses records that can't be true or that repeat another, whoever sends them.
-- `\S` finds a character that isn't whitespace. numeric accepts 'NaN' and ranks
-- it above every number, so the prices rule it out by name.
alter table public.events
  add constraint events_title_not_blank check (title ~ '\S'),
  add constraint events_category_known check (
    category in (
      'theatre', 'workshop', 'concert', 'museum', 'festival', 'sport', 'other'
    )
  ),
  add constraint events_area_not_blank check (area ~ '\S'),
  add constraint events_age_min_not_negative check (age_min >= 0),
  add constraint events_age_max_not_negative check (age_max >= 0),
  add constraint events_age_range_ordered check (age_min <= age_max),
  add constraint events_price_min_valid
    check (price_min >= 0 and price_min <> 'NaN'),
  add constraint events_price_max_valid
    check (price_max >= 0 and price_max <> 'NaN'),
  add constraint events_price_range_ordered check (price_min <= price_max),
  add constraint events_price_max_needs_min
    check (price_max is null or price_min is not null);

alter table public.event_performances
  add constraint event_performances_ends_after_start check (ends_at > starts_at),
  add constraint event_performances_at_most_24_hours
    check (ends_at <= starts_at + interval '24 hours'),
  add constraint event_performances_one_per_start unique (event_id, starts_at);
