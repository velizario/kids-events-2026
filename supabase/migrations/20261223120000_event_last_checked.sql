-- `event_details` as before, and also when the event was last checked at its
-- source; null for an event that wasn't collected. PostgreSQL can't add a
-- column to what a function returns, so the function is made anew. The site
-- reads the columns by name, so its previous version keeps working.
drop function public.event_details(uuid, timestamptz);

-- One event for its own page, with its performances that haven't ended at
-- `as_of` and the last one it has. An unknown or unpublished event gives no row:
-- the caller's access rules apply.
create function public.event_details(wanted_id uuid, as_of timestamptz)
returns table (
  event_id uuid,
  title text,
  category text,
  area text,
  age_min smallint,
  age_max smallint,
  price_min numeric,
  price_max numeric,
  description text,
  venue text,
  address text,
  organiser text,
  organiser_url text,
  performances jsonb,
  last_performance jsonb,
  checked_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.id,
    e.title,
    e.category,
    e.area,
    e.age_min,
    e.age_max,
    e.price_min,
    e.price_max,
    e.description,
    e.venue,
    e.address,
    e.organiser,
    e.organiser_url,
    coalesce(
      (
        -- Written in UTC by hand, as in `upcoming_event_cards`.
        select jsonb_agg(
          jsonb_build_object(
            'starts_at',
            to_char(p.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
            'ends_at',
            to_char(p.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          )
          order by p.starts_at
        )
        from public.event_performances as p
        where p.event_id = e.id
          -- The same rule as in `upcoming_event_cards`; a test compares them.
          and coalesce(p.ends_at, p.starts_at) > as_of
      ),
      '[]'::jsonb
    ),
    (
      select jsonb_build_object(
        'starts_at',
        to_char(p.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'ends_at',
        to_char(p.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      )
      from public.event_performances as p
      where p.event_id = e.id
      order by p.starts_at desc
      limit 1
    ),
    e.checked_at
  from public.events as e
  where e.id = wanted_id
$$;

revoke execute on function public.event_details(uuid, timestamptz)
  from public, service_role;
grant execute on function public.event_details(uuid, timestamptz)
  to anon, authenticated;
