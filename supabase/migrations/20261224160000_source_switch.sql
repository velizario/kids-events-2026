-- A switch for each source, for the administrator only. While it is off, the
-- source isn't collected, its events are treated as unpublished, and nobody is
-- reminded of it. A new source starts switched off.
alter table public.collection_sources
  add column is_enabled boolean not null default false,
  add column enabled_at timestamptz not null default now(),
  -- Empty until the first successful collection.
  alter column last_success_at drop not null;

-- What was collected before this switch goes on.
update public.collection_sources set is_enabled = true;

-- The sources that the collection job knows. Only the first one has given its
-- permission (docs/sources/).
insert into public.collection_sources (name, is_enabled)
  values
    ('sofia-puppet-theatre', true),
    ('sofia-opera', false),
    ('sofia-theatre', false)
  on conflict (name) do nothing;

-- A source that is switched on has 36 hours for its first collection.
create function public.note_source_switched_on()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.enabled_at := now();
  return new;
end
$$;

revoke execute on function public.note_source_switched_on()
  from public, anon, authenticated, service_role;

create trigger note_source_switched_on
  before update on public.collection_sources
  for each row
  when (new.is_enabled and not old.is_enabled)
  execute function public.note_source_switched_on();

-- Whether events of this source may be public. True for a source without a row,
-- so that a missing row never makes events disappear, and for no source.
create function public.source_is_shown(source text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select from public.collection_sources as s
    where s.name = source and not s.is_enabled
  )
$$;

-- The access rule below runs with the caller's rights and needs it.
revoke execute on function public.source_is_shown(text)
  from public, service_role;
grant execute on function public.source_is_shown(text)
  to anon, authenticated;

-- The list, an event's page and its calendar file all follow this rule.
alter policy "Published events are public" on public.events
  using (
    is_published and (source is null or public.source_is_shown(source))
  );

-- Whether the job may collect this source now.
create function public.source_is_enabled(source text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select from public.collection_sources as s
    where s.name = source and s.is_enabled
  )
$$;

revoke all on function public.source_is_enabled(text)
  from public, anon, authenticated, service_role;
grant execute on function public.source_is_enabled(text) to service_role;

-- As before, but it raises KE002 for a source that isn't switched on. The rights
-- stay as they are, here and below.
create or replace function public.store_collection(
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
  period_start timestamptz := from_day::timestamp at time zone 'Europe/Sofia';
  period_end timestamptz := until_day::timestamp at time zone 'Europe/Sofia';
  stored_upcoming integer;
  item jsonb;
  details public.events;
  field text;
  local_time text;
  moment timestamptz;
  item_key text;
  seen_keys text[] := '{}';
  -- The upcoming performances of one event in the input.
  starts timestamptz[];
  stored_id uuid;
  affected integer;
  events_added integer := 0;
  events_changed integer := 0;
  performances_added integer := 0;
  performances_removed integer := 0;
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

  -- Locked, so that switching off waits for this collection or stops it.
  if not exists (
    select from public.collection_sources
    where name = collected_source and is_enabled
    for update
  ) then
    raise exception 'The source "%" is switched off', collected_source
      using errcode = 'KE002';
  end if;

  -- Unpublished events count too.
  select count(*) into stored_upcoming
    from public.event_performances as p
    join public.events as e on e.id = p.event_id
    where e.source = collected_source
      and p.starts_at > now()
      and p.starts_at >= period_start and p.starts_at < period_end;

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
      moment := local_time::timestamp at time zone 'Europe/Sofia';
      -- Postgres moves a time that the clocks skip, so it comes back changed.
      if moment at time zone 'Europe/Sofia' <> local_time::timestamp then
        raise exception
          'Event "%": % doesn''t exist in Sofia, because the clocks skip it',
          item_key, local_time using errcode = '22023';
      end if;
      if moment > now() then
        starts := starts || moment;
      end if;
    end loop;

    details := jsonb_populate_record(null::public.events, item);

    select id into stored_id from public.events
      where source = collected_source and source_key = item_key;

    begin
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
    exception
      -- The table's own message doesn't say which event it was.
      when integrity_constraint_violation then
        raise exception 'Event "%": %', item_key, sqlerrm
          using errcode = sqlstate;
    end;

    insert into public.event_performances (event_id, starts_at)
      select stored_id, unnest(starts)
      on conflict (event_id, starts_at) do nothing;
    get diagnostics affected = row_count;
    performances_added := performances_added + affected;

    delete from public.event_performances
      where event_id = stored_id
        and starts_at > now()
        and starts_at >= period_start and starts_at < period_end
        and starts_at <> all (starts);
    get diagnostics affected = row_count;
    performances_removed := performances_removed + affected;
  end loop;

  -- Events that the source no longer lists stay, so that their address works.
  delete from public.event_performances as p
    using public.events as e
    where e.id = p.event_id
      and e.source = collected_source
      and e.source_key <> all (seen_keys)
      and p.starts_at > now()
      and p.starts_at >= period_start and p.starts_at < period_end;
  get diagnostics affected = row_count;
  performances_removed := performances_removed + affected;

  -- The error undoes the removals above.
  if performances_removed * 2 > stored_upcoming and accept_fewer is not true then
    raise exception 'The collection would remove % of % upcoming performances',
      performances_removed, stored_upcoming using errcode = 'KE001';
  end if;

  -- Only a collection that is stored counts, also one that changed nothing.
  update public.collection_sources set last_success_at = now()
    where name = collected_source;

  return jsonb_build_object(
    'events_added', events_added,
    'events_changed', events_changed,
    'performances_added', performances_added,
    'performances_removed', performances_removed,
    'performances_kept', stored_upcoming - performances_removed
  );
end
$$;

-- As before, but only for sources that are on, and with the time since a source
-- was switched on. `last_success_at` is null if it was never collected.
create or replace function public.quiet_sources()
returns table (source text, last_success_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.name, s.last_success_at
  from public.collection_sources as s
  where s.is_enabled
    -- `greatest` ignores null.
    and greatest(s.last_success_at, s.enabled_at) < now() - interval '36 hours'
  order by s.name
$$;

-- As before, for the same sources.
create or replace function public.take_due_alerts(site_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- As in `take_due_emails()`.
  pauses constant interval[] :=
    array['5 minutes', '15 minutes', '1 hour', '4 hours', '12 hours'];
  alerts jsonb;
begin
  perform public.check_site_key(site_key);

  -- Collected or switched since then.
  delete from public.source_alerts as a
    using public.collection_sources as s
    where s.name = a.source
      and not (
        s.is_enabled
        and a.quiet_since = greatest(s.last_success_at, s.enabled_at)
      );

  -- After 10 days, `upcoming_event_cards` leaves the events out.
  insert into public.source_alerts (source, quiet_since, kind)
    select
      q.source,
      greatest(s.last_success_at, s.enabled_at),
      case
        when s.last_success_at < now() - interval '10 days' then 'hidden'
        else 'quiet'
      end
    from public.quiet_sources() as q
    join public.collection_sources as s on s.name = q.source
    on conflict (source, quiet_since, kind) do nothing;

  -- The second email says all that the first one would.
  delete from public.source_alerts as a
    where a.kind = 'quiet' and a.sent_at is null
      and exists (
        select from public.source_alerts as later
        where later.source = a.source and later.kind = 'hidden'
      );

  with due as materialized (
    select a.id from public.source_alerts as a
    where a.sent_at is null and a.next_attempt_at <= now()
    order by a.created_at, a.id
    limit 10
    for update skip locked
  ), taken as (
    update public.source_alerts as a
      set attempts = a.attempts + 1,
        next_attempt_at =
          now() + coalesce(pauses[a.attempts + 1], interval '24 hours')
      from due
      where a.id = due.id
      returning a.*
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'kind', t.kind,
        'attempt', t.attempts,
        'source', t.source,
        -- Null if it was never collected.
        'last_success_at',
        to_char(
          s.last_success_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'
        )
      )
      order by t.created_at, t.id
    ),
    '[]'
  )
  into alerts
  from taken as t
  join public.collection_sources as s on s.name = t.source;
  return alerts;
end
$$;
