-- An infinite start would show a time that nobody stated.
alter table public.event_performances
  add constraint event_performances_start_is_finite check (isfinite(starts_at));

-- The same function with one more condition. Replacing it keeps its rights.
-- The list of upcoming events, one row per card: an event on one Sofia day,
-- with its performances that haven't ended at `as_of`. Without a known end, a
-- performance leaves when it starts. The caller's access rules apply.
create or replace function public.upcoming_event_cards(
  as_of timestamptz,
  page_size integer,
  page_offset integer
)
returns table (
  event_id uuid,
  day date,
  title text,
  category text,
  area text,
  age_min smallint,
  age_max smallint,
  price_min numeric,
  price_max numeric,
  performances jsonb
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.id,
    p.day,
    e.title,
    e.category,
    e.area,
    e.age_min,
    e.age_max,
    e.price_min,
    e.price_max,
    -- Written in UTC by hand: a plain timestamptz follows the session's zone.
    jsonb_agg(
      jsonb_build_object(
        'starts_at',
        to_char(p.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'ends_at',
        to_char(p.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      )
      order by p.starts_at
    )
  from public.events as e
  join (
    select
      event_id,
      starts_at,
      ends_at,
      (starts_at at time zone 'Europe/Sofia')::date as day
    from public.event_performances
  ) as p on p.event_id = e.id
  where coalesce(p.ends_at, p.starts_at) > as_of
    -- Changes no result, as no performance is longer than 24 hours. It lets
    -- the index on the start be used.
    and p.starts_at > as_of - interval '24 hours'
  group by e.id, p.day
  -- The ID makes the order total, so that pages neither repeat nor skip cards.
  order by p.day, min(p.starts_at), e.title collate "bg-x-icu", e.id
  -- `greatest` ignores null: no size or a negative one gives no cards, and no
  -- offset or a negative one starts at the first card.
  limit least(greatest(page_size, 0), 100)
  offset greatest(page_offset, 0)
$$;
