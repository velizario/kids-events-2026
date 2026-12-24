-- The same event can come from two sources, or from a source and a sender. The
-- list then shows one of them. That is decided while reading, so the other one
-- appears by itself when the first is hidden or its source is switched off.

-- What two spellings of the same title have in common: letters and digits in
-- lower case. Null if there are none.
create function public.title_key(title text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(
    regexp_replace(lower(title collate "bg-x-icu"), '[^[:alnum:]]+', '', 'g'), ''
  )
$$;

-- The same for a venue or an address: letters
-- and digits in lower case, without the words that some leave out and without a
-- postal code of Sofia. Null if nothing is left, which is equal to nothing.
create function public.match_key(written text)
returns text
language sql
immutable
set search_path = ''
as $$
  select string_agg(word, '' order by position)
  from regexp_split_to_table(
    lower(written collate "bg-x-icu"), '[^[:alnum:]]+'
  ) with ordinality as words (word, position)
  where word not in (
      '', 'гр', 'град', 'софия', 'ул', 'улица', 'бул', 'булевард', 'пл',
      'площад'
    )
    and word !~ '^1[0-9]{3}$'
$$;

-- The function below runs with the caller's rights and needs them.
revoke execute on function public.title_key(text), public.match_key(text)
  from public, service_role;
grant execute on function public.title_key(text), public.match_key(text)
  to anon, authenticated;

-- As before, and a performance is left out if a preferred event of another
-- origin has it too: the same title, start and address. Only if one of them has
-- no address is the venue compared: many places have a "big hall".
-- The access rules apply to that one as well, so one that isn't public hides
-- nothing. The rights stay as they are.
create or replace function public.upcoming_event_cards(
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
  is_match boolean,
  unchecked_since timestamptz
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
    e.is_match,
    public.unchecked_since(e.checked_at, as_of)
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
        events.checked_at is null
        or events.checked_at >= as_of - interval '10 days'
      )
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
    -- Before the filters could hide the preferred one: it hides this one also
    -- when it doesn't fit them itself.
    and not exists (
      select
      from public.event_performances as other_performance
      join public.events as other on other.id = other_performance.event_id
      where other_performance.starts_at = p.starts_at
        and other.id <> e.id
        and other.source is distinct from e.source
        -- Collected ones come first, because they are checked every day.
        and (other.source is null, other.created_at, other.id)
          < (e.source is null, e.created_at, e.id)
        and (
          other.checked_at is null
          or other.checked_at >= as_of - interval '10 days'
        )
        and public.title_key(other.title) = public.title_key(e.title)
        and coalesce(
          public.match_key(other.address) = public.match_key(e.address),
          public.match_key(other.venue) = public.match_key(e.venue)
        )
    )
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
    e.price_min, e.price_max, e.is_match, e.checked_at
  -- The ID makes the order total, so that pages neither repeat nor skip cards.
  order by
    e.is_match desc, p.day, min(p.starts_at), e.title collate "bg-x-icu", e.id
  -- `greatest` ignores null: no size or a negative one gives no cards, and no
  -- offset or a negative one starts at the first card.
  limit least(greatest(page_size, 0), 100)
  offset greatest(page_offset, 0)
$$;
