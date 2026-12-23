-- Who sent an event for approval. Nobody reads this through the public
-- interface: no role there has any right to it, and no policy allows anything.
-- The table has no rules of its own for the email, because Postgres writes a
-- record that breaks such a rule into its log. `submit_event()` checks it.
create table public.event_submissions (
  event_id uuid primary key references public.events (id) on delete cascade,
  contact_email text not null,
  -- For the limit of events an hour.
  submitted_at timestamptz not null default now(),
  -- SHA-256 of everything that was sent, to recognise a repeat.
  fingerprint bytea not null unique
);

alter table public.event_submissions enable row level security;
-- Supabase's default rights differ between projects.
revoke all on public.event_submissions
  from public, anon, authenticated, service_role;

-- Stores an event that a visitor sends for approval, unpublished:
--   { title, category, description, venue, address, area, age_min, age_max,
--     price_min, price_max, organiser, organiser_url, contact_email,
--     performances: [{ starts_at: "2027-01-10T09:00:00.000Z", ends_at }, ...] }
-- An optional detail that isn't known is null or absent.
-- Returns `stored`, `repeated` if the same was sent before, or `too_many` if 20
-- events were sent within the last hour.
--
-- Anything invalid raises 22023. Messages name the field and never hold what was
-- sent, not even an unknown key, because they end up in logs. For the same
-- reason everything is checked here before a cast or a rule of a table can fail:
-- Postgres's own messages repeat the value.
create function public.submit_event(submission jsonb)
returns text
language plpgsql
security definer
set search_path = ''
-- The caller can choose the session's zone, and the fingerprint holds times.
set timezone = 'UTC'
as $$
declare
  -- What JavaScript's trim() removes, so that the site and this function count
  -- the same characters.
  white_space constant text := E' \t\n\u000B\f\r\u00A0\u1680\u2000\u2001\u2002'
    '\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F'
    '\u3000\uFEFF';
  moment_form constant text :=
    '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:00\.000Z$';
  field text;
  max_length integer;
  is_required boolean;
  content text;
  amount numeric;
  -- The submission with trimmed texts and every key, also those not known.
  cleaned jsonb := '{}';
  details public.events;
  item jsonb;
  item_name text;
  starts_at timestamptz;
  ends_at timestamptz;
  starts timestamptz[] := '{}';
  ends timestamptz[] := '{}';
  sent_fingerprint bytea;
  new_id uuid;
begin
  if jsonb_typeof(submission) is distinct from 'object' then
    raise exception 'The submission must be an object' using errcode = '22023';
  end if;
  if submission - array[
    'title', 'category', 'description', 'venue', 'address', 'area', 'age_min',
    'age_max', 'price_min', 'price_max', 'organiser', 'organiser_url',
    'contact_email', 'performances'
  ] <> '{}' then
    raise exception 'The submission has an unknown key' using errcode = '22023';
  end if;

  for field, max_length, is_required in values
    ('title', 120, true),
    ('category', null, true),
    ('description', 2000, true),
    ('venue', 120, true),
    ('address', 200, true),
    ('area', null, false),
    ('organiser', 120, true),
    ('organiser_url', 500, false),
    ('contact_email', 254, true)
  loop
    if jsonb_typeof(submission -> field) not in ('string', 'null') then
      raise exception '% must be text', field using errcode = '22023';
    end if;
    content := btrim(
      replace(submission ->> field, E'\r\n', E'\n'), white_space
    );
    -- `\S` as in the rules of the table, which know a few more kinds of space.
    if is_required and (content ~ '\S') is not true then
      raise exception '% is missing', field using errcode = '22023';
    end if;
    if char_length(content) > max_length then
      raise exception '% must have at most % characters', field, max_length
        using errcode = '22023';
    end if;
    cleaned := cleaned || jsonb_build_object(field, content);
  end loop;

  if cleaned ->> 'category' not in (
    'theatre', 'workshop', 'concert', 'museum', 'festival', 'sport', 'other'
  ) then
    raise exception 'category is unknown' using errcode = '22023';
  end if;
  -- `AREA_NAMES` in app/domain/event-filters.ts; a test compares the two. Not a
  -- rule of the table, because events from elsewhere can name another area.
  if cleaned ->> 'area' not in (
    'Банкя', 'Витоша', 'Връбница', 'Възраждане', 'Изгрев', 'Илинден', 'Искър',
    'Красна поляна', 'Красно село', 'Кремиковци', 'Лозенец', 'Люлин',
    'Младост', 'Надежда', 'Нови Искър', 'Оборище', 'Овча купел', 'Панчарево',
    'Подуяне', 'Сердика', 'Слатина', 'Средец', 'Студентски', 'Триадица'
  ) then
    raise exception 'area must be a district of Sofia' using errcode = '22023';
  end if;
  if cleaned ->> 'organiser_url' !~ '^https?://\S+$' then
    raise exception 'organiser_url must be an http or https address'
      using errcode = '22023';
  end if;
  if cleaned ->> 'contact_email' !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'contact_email must be an email address'
      using errcode = '22023';
  end if;

  foreach field in array array['age_min', 'age_max', 'price_min', 'price_max']
  loop
    if jsonb_typeof(submission -> field) not in ('number', 'null') then
      raise exception '% must be a number', field using errcode = '22023';
    end if;
    -- Without zeros at the end, so that 7.5 and 7.50 are the same.
    amount := trim_scale((submission ->> field)::numeric);
    if field like 'age%' then
      if amount not between 0 and 12 or amount <> trunc(amount) then
        raise exception '% must be a whole number from 0 to 12', field
          using errcode = '22023';
      end if;
    elsif amount not between 0 and 999999.99 or amount <> round(amount, 2) then
      raise exception
        '% must be an amount from 0 to 999999.99 with at most two decimals',
        field using errcode = '22023';
    end if;
    cleaned := cleaned || jsonb_build_object(field, amount);
  end loop;

  details := jsonb_populate_record(null::public.events, cleaned);
  if details.age_min is null then
    raise exception 'age_min is missing' using errcode = '22023';
  end if;
  if details.age_max < details.age_min then
    raise exception 'age_max must not be below age_min' using errcode = '22023';
  end if;
  -- One price is sent as both.
  if num_nulls(details.price_min, details.price_max) = 1 then
    raise exception 'price_min and price_max must be given together'
      using errcode = '22023';
  end if;
  if details.price_max < details.price_min then
    raise exception 'price_max must not be below price_min'
      using errcode = '22023';
  end if;

  -- `case` makes sure that only a list is counted.
  if (
    case when jsonb_typeof(submission -> 'performances') = 'array'
      then jsonb_array_length(submission -> 'performances') between 1 and 10
    end
  ) is not true then
    raise exception 'performances must be a list of 1 to 10'
      using errcode = '22023';
  end if;
  for item, item_name in
    select value, 'Performance ' || ordinality
    from jsonb_array_elements(submission -> 'performances') with ordinality
    order by ordinality
  loop
    if jsonb_typeof(item) <> 'object' then
      raise exception '% must be an object', item_name using errcode = '22023';
    end if;
    if item - array['starts_at', 'ends_at'] <> '{}' then
      raise exception '% has an unknown key', item_name using errcode = '22023';
    end if;
    foreach field in array array['starts_at', 'ends_at'] loop
      continue when field = 'ends_at' and item ->> field is null;
      -- The form alone would let 30 February through to the cast.
      if (
        jsonb_typeof(item -> field) = 'string'
        and item ->> field ~ moment_form
        and pg_input_is_valid(item ->> field, 'timestamptz')
      ) is not true then
        raise exception
          '%: % must be a moment like 2027-01-10T09:00:00.000Z',
          item_name, field using errcode = '22023';
      end if;
    end loop;
    starts_at := (item ->> 'starts_at')::timestamptz;
    ends_at := (item ->> 'ends_at')::timestamptz;

    if starts_at <= now() then
      raise exception '%: starts_at must be later than now', item_name
        using errcode = '22023';
    end if;
    if starts_at > now() + interval '1 year' then
      raise exception '%: starts_at must be at most a year ahead', item_name
        using errcode = '22023';
    end if;
    if starts_at = any (starts) then
      raise exception '%: starts_at is there twice', item_name
        using errcode = '22023';
    end if;
    if ends_at <= starts_at then
      raise exception '%: ends_at must be later than starts_at', item_name
        using errcode = '22023';
    end if;
    if (ends_at at time zone 'Europe/Sofia')::date
      <> (starts_at at time zone 'Europe/Sofia')::date
    then
      raise exception '%: ends_at must be on the same day in Sofia', item_name
        using errcode = '22023';
    end if;
    -- A rule of the table. It matters on the day in October that has 25 hours.
    if ends_at > starts_at + interval '24 hours' then
      raise exception '%: ends_at must be within 24 hours of starts_at',
        item_name using errcode = '22023';
    end if;

    starts := array_append(starts, starts_at);
    ends := array_append(ends, ends_at);
  end loop;

  -- In order of time, so that the order of sending makes no difference.
  sent_fingerprint := sha256(convert_to((
    cleaned || jsonb_build_object('performances', (
      select jsonb_agg(jsonb_build_array(p.starts_at, p.ends_at)
        order by p.starts_at)
      from unnest(starts, ends) as p (starts_at, ends_at)
    ))
  )::text, 'UTF8'));

  -- Calls wait for each other from here on, so that two at once can neither
  -- store the same event twice nor pass the limit.
  perform pg_advisory_xact_lock(hashtextextended('submit_event', 0));

  -- Before the limit: a sender whose answer got lost must learn that it worked.
  if exists (
    select from public.event_submissions as s
    where s.fingerprint = sent_fingerprint
  ) then
    return 'repeated';
  end if;
  if (
    select count(*) from public.event_submissions as s
    where s.submitted_at > now() - interval '1 hour'
  ) >= 20 then
    return 'too_many';
  end if;

  -- Visitors can read `created_at` of a published event, and it stays when the
  -- sender's details are deleted. So it doesn't say when the event was sent.
  insert into public.events (
    created_at, is_published, title, category, description, venue, address, area,
    age_min, age_max, price_min, price_max, organiser, organiser_url
  ) values (
    'epoch', false, details.title, details.category, details.description, details.venue,
    details.address, details.area, details.age_min, details.age_max,
    details.price_min, details.price_max, details.organiser,
    details.organiser_url
  )
  returning id into new_id;
  insert into public.event_performances (event_id, starts_at, ends_at)
    select new_id, p.starts_at, p.ends_at
    from unnest(starts, ends) as p (starts_at, ends_at);
  insert into public.event_submissions (event_id, contact_email, fingerprint)
    values (new_id, cleaned ->> 'contact_email', sent_fingerprint);

  return 'stored';
end
$$;

-- It writes with its owner's rights, and visitors may call it: they have no
-- other right to write. Nobody else needs it.
revoke all on function public.submit_event(jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.submit_event(jsonb) to anon;
