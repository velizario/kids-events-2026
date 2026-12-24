-- Organisers cancel their own published event at once, withdraw what waits, and
-- send changes that the administrator decides on like on any sent event.

-- Apart from `is_published`, so that hiding by the administrator and cancelling
-- by the organiser don't undo each other.
alter table public.events add column cancelled_at timestamptz;

-- A change is a submission of its own, whose event holds the new details and is
-- never published. Null for a new event.
alter table public.event_submissions
  add column changes_event uuid references public.events (id) on delete cascade,
  add constraint event_submissions_decision_check
    check (decision in ('approved', 'refused', 'withdrawn'));
create index event_submissions_changes_event_idx
  on public.event_submissions (changes_event);
-- One change of an event waits at a time.
create unique index event_submissions_one_change_waits
  on public.event_submissions (changes_event)
  where decision is null;

-- An event would be public twice, also if somebody does this by hand.
create function public.keep_change_unpublished()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select from public.event_submissions as s
    where s.event_id = new.id and s.changes_event is not null
  ) then
    raise exception 'This is a change of another event: decide on it instead'
      using errcode = '22023';
  end if;
  return new;
end
$$;
create trigger keep_change_unpublished
  before update of is_published on public.events
  for each row when (new.is_published)
  execute function public.keep_change_unpublished();

-- The details of a change go with it, also when the event it changes is deleted.
create function public.delete_details_of_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.events as e where e.id = old.event_id;
  return null;
end
$$;
create trigger delete_details_of_change
  after delete on public.event_submissions
  for each row when (old.changes_event is not null)
  execute function public.delete_details_of_change();

-- Withdrawing is a decision that nobody has to hear about.
drop trigger add_result_email on public.event_submissions;
create trigger add_result_email
  after update of decision on public.event_submissions
  for each row when (
    old.decision is null and new.decision in ('approved', 'refused')
  )
  execute function public.add_due_email();

-- As before, but without cancelled events.
create or replace function public.upcoming_event_cards(
  as_of timestamptz,
  page_size integer,
  page_offset integer,
  on_weekdays smallint[] default null,
  at_times text[] default null,
  for_age smallint default null,
  in_categories text[] default null,
  in_area text default null,
  price_limit numeric default null
)
returns table(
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
      and events.cancelled_at is null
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

-- As before, and says whether the event is cancelled.
drop function public.event_details(uuid, timestamptz);
create function public.event_details(wanted_id uuid, as_of timestamptz)
returns table(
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
  checked_at timestamptz,
  unchecked_since timestamptz,
  is_cancelled boolean
)
language sql
stable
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
    e.checked_at,
    public.unchecked_since(e.checked_at, as_of),
    e.cancelled_at is not null
  from public.events as e
  where e.id = wanted_id
$$;

revoke execute on function public.event_details(uuid, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.event_details(uuid, timestamptz)
  to anon, authenticated;

-- As before, and knows cancelled and withdrawn events.
create or replace function public.event_state(wanted_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when s.decision in ('refused', 'withdrawn') then s.decision
    when public.event_is_over(e.id) then 'over'
    when e.is_published and e.source is not null
      and not public.source_is_shown(e.source) then 'sourceOff'
    when e.is_published and e.cancelled_at is not null then 'cancelled'
    when e.is_published then 'published'
    when s.event_id is not null and s.decision is null then 'waiting'
    else 'hidden'
  end
  from public.events as e
  left join public.event_submissions as s on s.event_id = e.id
  where e.id = wanted_id
$$;

-- What `submit_event()` did before, now also for a change of `changed_event`.
-- Whoever calls it checks first who may change that event.
create function public.store_submission(submission jsonb, changed_event uuid)
returns text
language plpgsql
set search_path = ''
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
  )::text || coalesce(changed_event::text, ''), 'UTF8'));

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
  insert into public.event_submissions (
    event_id, contact_email, fingerprint, changes_event
  ) values (
    new_id, cleaned ->> 'contact_email', sent_fingerprint, changed_event
  );

  return 'stored';
end
$$;

-- As before.
create or replace function public.submit_event(submission jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.store_submission(submission, null);
end
$$;

-- As before. Approving a change puts it into the event that it changes, which
-- keeps its address and stays hidden or cancelled if it was.
create or replace function public.decide_submission_as_admin(
  wanted_id uuid,
  verdict text,
  reason text
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  -- What JavaScript's trim() removes, as in `submit_event`.
  white_space constant text := E' \t\n\u000B\f\r\u00A0\u1680\u2000\u2001\u2002'
    '\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F'
    '\u3000\uFEFF';
  cleaned_reason text := btrim(replace(reason, E'\r\n', E'\n'), white_space);
  earlier_decision text;
  changed_event uuid;
begin
  if (verdict in ('approved', 'refused')) is not true then
    raise exception 'verdict must be approved or refused'
      using errcode = '22023';
  end if;
  -- `\S` knows a few more kinds of space.
  if cleaned_reason !~ '\S' then
    cleaned_reason := null;
  end if;
  if char_length(cleaned_reason) > 500 then
    raise exception 'reason must have at most 500 characters'
      using errcode = '22023';
  end if;
  if verdict = 'approved' and cleaned_reason is not null then
    raise exception 'reason is only for refusing' using errcode = '22023';
  end if;

  -- Decisions on one event wait for each other here. What was decided is read
  -- in a statement of its own, which sees what the one before has stored. The
  -- event is locked first, as when it is deleted, so that the two can't block
  -- each other.
  -- The event comes before its change, as when an organiser cancels it.
  select s.changes_event into changed_event
    from public.event_submissions as s where s.event_id = wanted_id;
  perform from public.events as e where e.id = changed_event for update;
  perform from public.events as e where e.id = wanted_id for update;

  select coalesce(s.decision, case when e.is_published then 'approved' end)
    into earlier_decision
    from public.event_submissions as s
    join public.events as e on e.id = s.event_id
    where s.event_id = wanted_id;
  if not found then
    return 'not_found';
  end if;
  if earlier_decision is not null then
    return 'already_' || earlier_decision;
  end if;
  if verdict = 'approved' and public.event_is_over(wanted_id) then
    return 'over';
  end if;

  update public.event_submissions as s
    set decision = verdict, decided_at = now(), refusal_reason = cleaned_reason
    where s.event_id = wanted_id;
  if changed_event is not null then
    perform public.allow_sending_again(wanted_id);
  end if;
  if verdict = 'approved' then
    if changed_event is null then
      update public.events as e set is_published = true where e.id = wanted_id;
    else
      perform public.apply_change(wanted_id, changed_event);
    end if;
  end if;
  return 'decided';
end
$$;

-- After this, the same details count as new. As when a block ends.
create function public.allow_sending_again(sent_id uuid)
returns void
language sql
set search_path = ''
as $$
  update public.event_submissions as s
    set fingerprint = sha256(s.fingerprint || uuid_send(gen_random_uuid()))
    where s.event_id = sent_id;
$$;

create function public.apply_change(change_id uuid, changed_event uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.events as e
    set (
      title, category, description, venue, address, area, age_min, age_max,
      price_min, price_max, organiser, organiser_url
    ) = (
      select
        c.title, c.category, c.description, c.venue, c.address, c.area,
        c.age_min, c.age_max, c.price_min, c.price_max, c.organiser,
        c.organiser_url
      from public.events as c where c.id = change_id
    )
    where e.id = changed_event;
  delete from public.event_performances as p where p.event_id = changed_event;
  insert into public.event_performances (event_id, starts_at, ends_at)
    select changed_event, p.starts_at, p.ends_at
    from public.event_performances as p where p.event_id = change_id;
  -- An event like the earlier version is a new one from now on.
  perform public.allow_sending_again(changed_event);
end
$$;

-- As before, and for a change also the event that it changes. That one is without
-- the dates that were over when the change was sent: it stays the same when an
-- email is tried again, and a change can hold only coming dates.
create or replace function public.submission_for_review(
  site_key text,
  wanted_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.check_site_key(site_key);

  return (
    select to_jsonb(d) || jsonb_build_object(
      'contact_email', s.contact_email,
      -- The administrator can also publish an event by hand.
      'decision',
      coalesce(s.decision, case when e.is_published then 'approved' end),
      'refusal_reason', s.refusal_reason,
      'is_over', public.event_is_over(e.id),
      'is_published', e.is_published,
      'changes', (
        select to_jsonb(now_public) || jsonb_build_object(
          'is_published', changed.is_published
        )
        from public.events as changed
        cross join public.event_details(changed.id, s.submitted_at)
          as now_public
        where changed.id = s.changes_event
      )
    )
    from public.event_submissions as s
    join public.events as e on e.id = s.event_id
    -- The owner's rights apply here, so it finds unpublished events too.
    cross join public.event_details(e.id, '-infinity') as d
    where s.event_id = wanted_id
  );
end
$$;

-- As before, but an email about a change says so and leads to the event itself.
create or replace function public.take_due_emails(site_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- After the first try, the second and so on; then once a day.
  pauses constant interval[] :=
    array['5 minutes', '15 minutes', '1 hour', '4 hours', '12 hours'];
  emails jsonb;
begin
  perform public.check_site_key(site_key);

  -- Nobody has to look at these any more. They go first, so that they take no
  -- place from others. What another run is working on is left to it.
  with needless as materialized (
    select m.id from public.event_emails as m
    where m.kind = 'review' and m.sent_at is null
      and not public.event_is_waiting(m.event_id)
    for update skip locked
  )
  delete from public.event_emails as m using needless where m.id = needless.id;

  with due as materialized (
    select m.id from public.event_emails as m
    where m.sent_at is null and m.next_attempt_at <= now()
    order by m.created_at, m.id
    limit 10
    for update skip locked
  ), taken as (
    update public.event_emails as m
      set attempts = m.attempts + 1,
        next_attempt_at =
          now() + coalesce(pauses[m.attempts + 1], interval '24 hours')
      from due
      where m.id = due.id
      returning m.*
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'kind', t.kind,
        'attempt', t.attempts,
        -- The review link opens the change; the result is about the event.
        'event_id', case
          when t.kind = 'review' then t.event_id
          else coalesce(s.changes_event, t.event_id)
        end,
        'is_change', s.changes_event is not null
      ) || case
        when t.kind = 'review' then jsonb_build_object(
          'event',
          public.submission_for_review(site_key, t.event_id) - 'contact_email'
        )
        else jsonb_build_object(
          'title', e.title,
          'refusal_reason', s.refusal_reason,
          'to', s.contact_email
        )
      end
      order by t.created_at, t.id
    ),
    '[]'
  )
  into emails
  from taken as t
  join public.event_submissions as s on s.event_id = t.event_id
  join public.events as e on e.id = t.event_id;
  return emails;
end
$$;

-- As before, without changes that are decided and what was withdrawn.
create or replace function public.admin_find_events(wanted text)
returns table(event_id uuid, title text, state text, starts_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cleaned constant text := lower(btrim(wanted));
  wanted_id constant uuid := substring(
    cleaned from
    '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
  )::uuid;
begin
  perform public.check_admin();
  if (cleaned <> '') is not true then
    return;
  end if;
  return query
    select
      e.id,
      e.title,
      public.event_state(e.id),
      coalesce(dates.next_start, dates.last_start)
    from public.events as e
    cross join lateral (
      select
        min(p.starts_at) filter (
          where coalesce(p.ends_at, p.starts_at) > now()
        ) as next_start,
        max(p.starts_at) as last_start
      from public.event_performances as p
      where p.event_id = e.id
    ) as dates
    where not public.is_put_away(e.id) and case
      when wanted_id is not null then e.id = wanted_id
      -- Not `like`, in which `%` and `_` have a meaning.
      else position(cleaned in lower(e.title)) > 0
    end
    order by dates.next_start nulls last, dates.last_start desc nulls last, e.id
    limit 21;
end
$$;

create or replace function public.admin_event(wanted_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.check_admin();
  return (
    select to_jsonb(d) || jsonb_build_object(
      'state', public.event_state(e.id),
      'is_published', e.is_published,
      -- Hidden, also if it is over: what never was approved can't be shown.
      'can_show', not e.is_published
        and (s.event_id is null or s.decision is not distinct from 'approved')
        and s.changes_event is null,
      'source', e.source,
      -- Null for a collected event, and once the sender's address was deleted.
      'contact_email', s.contact_email,
      'is_sender_blocked', exists (
        select from public.blocked_senders as b
        where b.email = lower(s.contact_email)
      )
    )
    from public.events as e
    -- The owner's rights apply here, so it finds unpublished events too.
    cross join public.event_details(e.id, '-infinity') as d
    left join public.event_submissions as s on s.event_id = e.id
    where e.id = wanted_id and not public.is_put_away(e.id)
  );
end
$$;

create or replace function public.admin_show_event(
  wanted_id uuid,
  is_shown boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  earlier_decision text;
  was_sent boolean;
  shown_source text;
begin
  perform public.check_admin();
  -- Before the submission, as in `decide_submission_as_admin()`.
  select e.source into shown_source
    from public.events as e where e.id = wanted_id for update;
  if not found or exists (
    select from public.event_submissions as s
    where s.event_id = wanted_id and s.changes_event is not null
  ) then
    return 'not_found';
  end if;
  if is_shown is not true then
    perform public.hide_event(wanted_id);
    return 'done';
  end if;

  select s.decision into earlier_decision
    from public.event_submissions as s where s.event_id = wanted_id;
  was_sent := found;
  if not exists (
    select from public.events as e where e.id = wanted_id and e.is_published
  ) then
    if was_sent and earlier_decision is distinct from 'approved' then
      return coalesce(earlier_decision, 'waiting');
    end if;
    update public.events as e set is_published = true where e.id = wanted_id;
  end if;
  return case
    when shown_source is null or public.source_is_shown(shown_source)
      then 'done'
    else 'source_off'
  end;
end
$$;

-- Nothing that the administrator still looks at.
create function public.is_put_away(wanted_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select from public.event_submissions as s
    where s.event_id = wanted_id and s.decision is not null
      and (s.changes_event is not null or s.decision = 'withdrawn')
  )
$$;

-- The event, locked, if it was sent from this address and isn't a change.
create function public.lock_own_event(wanted_id uuid, my_email text)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  perform from public.events as e where e.id = wanted_id for update;
  return exists (
    select from public.event_submissions as s
    where s.event_id = wanted_id and lower(s.contact_email) = my_email
      and s.changes_event is null
      and s.decision is distinct from 'withdrawn'
  );
end
$$;

-- Withdraws the event itself while it waits, or a change of it that waits.
create function public.withdraw_waiting(wanted_id uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  withdrawn uuid;
  is_done boolean := false;
begin
  -- The rows of events before those of submissions, as when deciding.
  perform from public.events as e
    join public.event_submissions as s on s.event_id = e.id
    where s.changes_event = wanted_id and s.decision is null
    for update of e;
  -- Both wait if the administrator published the event by hand and hid it again.
  for withdrawn in
    update public.event_submissions as s
      set decision = 'withdrawn', decided_at = now()
      where (s.event_id = wanted_id or s.changes_event = wanted_id)
        and s.decision is null
        and not exists (
          select from public.events as e
          where e.id = s.event_id and e.is_published
        )
      returning s.event_id
  loop
    perform public.allow_sending_again(withdrawn);
    is_done := true;
  end loop;
  return is_done;
end
$$;

-- As before, and the changes of an event go at the latest with its sender's
-- address, also one that still waits: nobody could manage it any more.
create or replace function public.delete_old_submissions()
returns void
language sql
set search_path = ''
as $$
  with over as (
    select s.event_id
    from public.event_submissions as s
    where coalesce(
      (
        select max(coalesce(p.ends_at, p.starts_at))
        from public.event_performances as p
        where p.event_id = s.event_id
      ),
      -- An event without any performance.
      s.submitted_at
    ) <= now() - interval '30 days'
  ), due as (
    select o.event_id from over as o
    union
    select s.event_id
    from public.event_submissions as s
    join over as o on o.event_id = s.changes_event
  ), never_approved as (
    -- Performances go with their event.
    delete from public.events as e
    using due
    where e.id = due.event_id and not e.is_published
  )
  delete from public.event_submissions as s
  using due
  where s.event_id = due.event_id;
$$;

-- For the organiser who sent it. `step` is `cancel`, `restore` or `withdraw`.
-- Gives `done`, `not_possible` in the event's state, or `not_found`.
create function public.manage_my_event(wanted_id uuid, step text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  my_email constant text := public.organiser_email();
  state text;
begin
  if (step in ('cancel', 'restore', 'withdraw')) is not true then
    raise exception 'step is unknown' using errcode = '22023';
  end if;
  if not public.lock_own_event(wanted_id, my_email) then
    return 'not_found';
  end if;
  state := public.event_state(wanted_id);

  if step = 'withdraw' then
    return case when public.withdraw_waiting(wanted_id)
      then 'done' else 'not_possible' end;
  end if;
  -- A second tap changes nothing.
  if state = (case step when 'cancel' then 'cancelled' else 'published' end) then
    return 'done';
  end if;
  if state <> (case step when 'cancel' then 'published' else 'cancelled' end) then
    return 'not_possible';
  end if;
  update public.events as e
    set cancelled_at = case when step = 'cancel' then now() end
    where e.id = wanted_id;
  if step = 'cancel' then
    perform public.withdraw_waiting(wanted_id);
  end if;
  return 'done';
end
$$;

-- For the organiser who sent it. Gives `stored`, `repeated` or `too_many` like
-- `submit_event()`, `change_waits`, `not_possible` or `not_found`.
create function public.change_my_event(wanted_id uuid, submission jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  my_email constant text := public.organiser_email();
  answer text;
begin
  -- Before the event, as in `admin_block_sender()`, so that the two can't block
  -- each other.
  perform pg_advisory_xact_lock(hashtextextended('submit_event', 0));
  if not public.lock_own_event(wanted_id, my_email) then
    return 'not_found';
  end if;
  if public.event_state(wanted_id) <> 'published' then
    return 'not_possible';
  end if;
  -- Whatever was sent along: the address is the proven one.
  begin
    answer := public.store_submission(
      submission || jsonb_build_object('contact_email', my_email), wanted_id
    );
  exception when unique_violation then
    return 'change_waits';
  end;
  return answer;
end
$$;

-- One's own event with all details, for its page: `event` as it is now,
-- `state`, `refusal_reason`, and the last change, unless it was approved or
-- withdrawn. Null if there is no such event.
create function public.my_event(wanted_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  my_email constant text := public.organiser_email();
begin
  return (
    select jsonb_build_object(
      'event', to_jsonb(d),
      'state', public.event_state(e.id),
      'refusal_reason', s.refusal_reason
    ) || public.last_change(e.id)
    from public.event_submissions as s
    join public.events as e on e.id = s.event_id
    cross join public.event_details(e.id, now()) as d
    where s.event_id = wanted_id and lower(s.contact_email) = my_email
      and s.changes_event is null
      and s.decision is distinct from 'withdrawn'
  );
end
$$;

-- What the organiser has to know about the last change of an event.
create function public.last_change(wanted_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'change_state', case
      when last.event_id is null or last.decision = 'approved' then null
      else coalesce(last.decision, 'waiting')
    end,
    'change_refusal_reason', last.refusal_reason
  )
  from (select) as always
  left join lateral (
    select s.event_id, s.decision, s.refusal_reason
    from public.event_submissions as s
    where s.changes_event = wanted_id and s.decision is distinct from 'withdrawn'
    order by s.submitted_at desc, s.event_id
    limit 1
  ) as last on true
$$;

-- As before, with cancelled events and the last change, and without the changes
-- themselves and what was withdrawn.
drop function public.my_events();
create function public.my_events()
returns table(
  event_id uuid,
  title text,
  state text,
  refusal_reason text,
  starts_at timestamptz,
  change_state text,
  change_refusal_reason text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  my_email constant text := public.organiser_email();
begin
  return query
    select
      e.id,
      e.title,
      case
        when s.decision = 'refused' then 'refused'
        when public.event_is_over(e.id) then 'over'
        when e.is_published and e.cancelled_at is not null then 'cancelled'
        when e.is_published then 'published'
        when s.decision = 'approved' then 'hidden'
        else 'waiting'
      end,
      s.refusal_reason,
      coalesce(dates.next_start, dates.last_start),
      changed.last ->> 'change_state',
      changed.last ->> 'change_refusal_reason'
    from public.event_submissions as s
    join public.events as e on e.id = s.event_id
    cross join lateral (
      select
        min(p.starts_at) filter (
          where coalesce(p.ends_at, p.starts_at) > now()
        ) as next_start,
        max(p.starts_at) as last_start
      from public.event_performances as p
      where p.event_id = e.id
    ) as dates
    cross join lateral (select public.last_change(e.id) as last) as changed
    where lower(s.contact_email) = my_email
      and s.changes_event is null
      and s.decision is distinct from 'withdrawn'
    order by dates.last_start desc nulls last, e.id;
end
$$;

-- As before, and says which are changes.
create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.check_admin();
  return jsonb_build_object(
    'waiting', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'event_id', e.id,
            'title', e.title,
            'is_change', s.changes_event is not null,
            'starts_at', (
              select min(p.starts_at) from public.event_performances as p
              where p.event_id = e.id
                and coalesce(p.ends_at, p.starts_at) > now()
            )
          )
          order by s.submitted_at, e.id
        ),
        '[]'
      )
      from public.event_submissions as s
      join public.events as e on e.id = s.event_id
      where public.event_is_waiting(e.id)
    ),
    'sources', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'name', c.name,
            'is_enabled', c.is_enabled,
            'has_permission', c.has_permission,
            'last_success_at', c.last_success_at
          )
          order by c.name
        ),
        '[]'
      )
      from public.collection_sources as c
    ),
    'blocked', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('email', b.email, 'blocked_at', b.blocked_at)
          order by b.blocked_at desc, b.email
        ),
        '[]'
      )
      from public.blocked_senders as b
    )
  );
end
$$;

revoke all on function
  public.keep_change_unpublished(),
  public.delete_details_of_change(),
  public.store_submission(jsonb, uuid),
  public.allow_sending_again(uuid),
  public.apply_change(uuid, uuid),
  public.is_put_away(uuid),
  public.lock_own_event(uuid, text),
  public.withdraw_waiting(uuid),
  public.last_change(uuid),
  public.manage_my_event(uuid, text),
  public.change_my_event(uuid, jsonb),
  public.my_event(uuid),
  public.my_events()
  from public, anon, authenticated, service_role;
grant execute on function
  public.manage_my_event(uuid, text),
  public.change_my_event(uuid, jsonb),
  public.my_event(uuid),
  public.my_events()
  to authenticated;
