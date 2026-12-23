-- `upcoming_event_cards` as before, now with filters. PostgreSQL can't add a
-- column to what a function returns, so the function is made anew. Without
-- filters it gives the same cards in the same order, so the previous version of
-- the site keeps working.
drop function public.upcoming_event_cards(timestamptz, integer, integer);

-- The list of upcoming events, one row per card: an event on one Sofia day,
-- with its performances that haven't ended at `as_of`. Without a known end, a
-- performance leaves when it starts. The caller's access rules apply.
--
-- A filter that is null or empty allows everything. An event that doesn't state
-- a detail that is filtered by isn't ruled out by it, but comes after all
-- matches, with `is_match` false.
create function public.upcoming_event_cards(
  as_of timestamptz,
  page_size integer,
  page_offset integer,
  -- 1 is Monday and 7 is Sunday.
  on_weekdays smallint[] default null,
  -- 'morning' before 12:00, 'afternoon' before 17:00, then 'evening'.
  at_times text[] default null,
  for_age smallint default null,
  in_categories text[] default null,
  in_area text default null,
  -- For the lowest price. 0 means free: the highest price is then 0 too.
  price_limit numeric default null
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
  performances jsonb,
  is_match boolean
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
    ),
    e.is_match
  from (
    select
      events.*,
      coalesce(fits.all_details, false) as is_match
    from public.events
    cross join lateral (
      -- Null for a detail that isn't stated. `and` gives false if one detail
      -- doesn't fit, and otherwise null if one isn't stated.
      select
        (
          for_age is null
          or case
            when num_nulls(events.age_min, events.age_max) < 2 then
              for_age between coalesce(events.age_min, for_age)
                and coalesce(events.age_max, for_age)
          end
        )
        and (in_area is null or events.area = in_area)
        and (
          price_limit is null
          or case
            when price_limit = 0 then
              events.price_min = 0 and events.price_max = 0
            else events.price_min <= price_limit
          end
        ) as all_details
    ) as fits
    where fits.all_details is not false
      and (
        coalesce(cardinality(in_categories), 0) = 0
        or events.category = any (in_categories)
      )
  ) as e
  join (
    select
      event_id,
      starts_at,
      ends_at,
      (starts_at at time zone 'Europe/Sofia')::date as day,
      (starts_at at time zone 'Europe/Sofia')::time as sofia_time
    from public.event_performances
  ) as p on p.event_id = e.id
  where coalesce(p.ends_at, p.starts_at) > as_of
    -- Changes no result, as no performance is longer than 24 hours. It lets
    -- the index on the start be used.
    and p.starts_at > as_of - interval '24 hours'
    and (
      coalesce(cardinality(on_weekdays), 0) = 0
      or extract(isodow from p.day) = any (on_weekdays)
    )
    and (
      coalesce(cardinality(at_times), 0) = 0
      or case
        when p.sofia_time < '12:00' then 'morning'
        when p.sofia_time < '17:00' then 'afternoon'
        else 'evening'
      end = any (at_times)
    )
  group by
    e.id, p.day, e.title, e.category, e.area, e.age_min, e.age_max,
    e.price_min, e.price_max, e.is_match
  -- The ID makes the order total, so that pages neither repeat nor skip cards.
  order by
    e.is_match desc, p.day, min(p.starts_at), e.title collate "bg-x-icu", e.id
  -- `greatest` ignores null: no size or a negative one gives no cards, and no
  -- offset or a negative one starts at the first card.
  limit least(greatest(page_size, 0), 100)
  offset greatest(page_offset, 0)
$$;

-- Supabase's default rights differ between projects, so service_role is named.
revoke execute on function public.upcoming_event_cards(
  timestamptz, integer, integer, smallint[], text[], smallint, text[], text,
  numeric
) from public, service_role;
grant execute on function public.upcoming_event_cards(
  timestamptz, integer, integer, smallint[], text[], smallint, text[], text,
  numeric
) to anon, authenticated;
