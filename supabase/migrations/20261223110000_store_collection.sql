-- Stores what a source has in its programme from `from_day` until the day before
-- `until_day`, as one step. Each event is
--   { key, title, category, area, age_min, description, venue, address,
--     organiser, organiser_url, performances: ["2027-01-10T11:00", ...] }
-- with days and times of Sofia. Anything invalid raises an error, and an error
-- anywhere undoes everything.
-- Performances that have started are ignored: they stay as they are stored.
create function public.store_collection(
  collected_source text,
  from_day date,
  until_day date,
  collected_events jsonb,
  accept_fewer boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  item jsonb;
  details public.events;
  field text;
  local_time text;
  item_key text;
  seen_keys text[] := '{}';
  -- The upcoming performances of one event in the input.
  starts timestamptz[];
  stored_id uuid;
  affected integer;
  events_added integer := 0;
  events_changed integer := 0;
  performances_added integer := 0;
begin
  if coalesce(collected_source, '') !~ '\S' then
    raise exception 'A collection needs a source' using errcode = '22023';
  end if;
  -- `is not true` also refuses a missing day.
  if (from_day < until_day) is not true then
    raise exception 'from_day (%) must be before until_day (%)',
      from_day, until_day using errcode = '22023';
  end if;
  if jsonb_typeof(collected_events) is distinct from 'array' then
    raise exception 'collected_events must be an array' using errcode = '22023';
  end if;

  -- Two collections of one source wait for each other.
  perform pg_advisory_xact_lock(hashtextextended(collected_source, 0));

  for item in select value from jsonb_array_elements(collected_events) loop
    item_key := item ->> 'key';
    foreach field in array array[
      'key', 'title', 'category', 'venue', 'address', 'organiser',
      'organiser_url'
    ] loop
      if coalesce(item ->> field, '') !~ '\S' then
        raise exception 'Event "%" has no %', item_key, field
          using errcode = '22023';
      end if;
    end loop;

    if item_key = any (seen_keys) then
      raise exception 'Event "%" is in the collection twice', item_key
        using errcode = '22023';
    end if;
    seen_keys := seen_keys || item_key;

    if jsonb_typeof(item -> 'performances') is distinct from 'array' then
      raise exception 'Event "%" has no list of performances', item_key
        using errcode = '22023';
    end if;

    starts := '{}';
    for local_time in
      select distinct value from jsonb_array_elements_text(item -> 'performances')
    loop
      -- A cast alone would drop a zone without a word, and accept 24:00.
      if (
        local_time
          ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]$'
      ) is not true then
        raise exception 'Event "%": "%" isn''t a time like 2027-01-10T11:00',
          item_key, local_time using errcode = '22023';
      end if;
      if local_time::timestamp < from_day or local_time::timestamp >= until_day
      then
        raise exception 'Event "%": % is outside the period', item_key, local_time
          using errcode = '22023';
      end if;
      if local_time::timestamp at time zone 'Europe/Sofia' > now() then
        starts := starts || (local_time::timestamp at time zone 'Europe/Sofia');
      end if;
    end loop;

    details := jsonb_populate_record(null::public.events, item);

    select id into stored_id from public.events
      where source = collected_source and source_key = item_key;

    if stored_id is null then
      continue when starts = '{}';

      insert into public.events (
        source, source_key, checked_at, is_published,
        title, category, area, age_min, description,
        venue, address, organiser, organiser_url
      ) values (
        collected_source, item_key, now(), true,
        details.title, details.category, details.area, details.age_min,
        details.description, details.venue, details.address, details.organiser,
        details.organiser_url
      )
      returning id into stored_id;
      events_added := events_added + 1;
    else
      -- `is_published` is the administrator's decision, so it isn't touched.
      update public.events as e set
        title = details.title,
        category = details.category,
        area = details.area,
        age_min = details.age_min,
        description = details.description,
        venue = details.venue,
        address = details.address,
        organiser = details.organiser,
        organiser_url = details.organiser_url
      where e.id = stored_id
        and (
          e.title, e.category, e.area, e.age_min, e.description,
          e.venue, e.address, e.organiser, e.organiser_url
        ) is distinct from (
          details.title, details.category, details.area, details.age_min,
          details.description, details.venue, details.address,
          details.organiser, details.organiser_url
        );
      get diagnostics affected = row_count;
      events_changed := events_changed + affected;

      update public.events set checked_at = now() where id = stored_id;
    end if;

    insert into public.event_performances (event_id, starts_at)
      select stored_id, unnest(starts)
      on conflict (event_id, starts_at) do nothing;
    get diagnostics affected = row_count;
    performances_added := performances_added + affected;
  end loop;

  return jsonb_build_object(
    'events_added', events_added,
    'events_changed', events_changed,
    'performances_added', performances_added
  );
end
$$;
