-- The events for search engines, what visitors say is wrong with an event, and
-- how much the site is used.

-- Every event that the list shows at `as_of`, each once. One array, because the
-- interface cuts off rows after the first 1,000.
create function public.upcoming_event_ids(as_of timestamptz)
returns uuid[]
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  -- The most that `upcoming_event_cards()` gives at a time.
  page_size constant integer := 100;
  found_ids uuid[] := '{}';
  page_ids uuid[];
begin
  -- The end is only against a list without end.
  for page in 0..499 loop
    select array_agg(c.event_id) into page_ids
      from public.upcoming_event_cards(as_of, page_size, page * page_size) as c;
    exit when page_ids is null;
    found_ids := found_ids || page_ids;
  end loop;
  return array(select distinct i from unnest(found_ids) as i order by i);
end
$$;

-- What visitors say is wrong, until the admin closes it. The rest is for the
-- email to the admin, as in `source_alerts`.
create table public.event_reports (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  kind text not null
    check (kind in ('time', 'place', 'price', 'cancelled', 'other')),
  message text check (message ~ '\S' and char_length(message) <= 500),
  reported_at timestamptz not null default now(),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  -- A short code for why the last try failed.
  last_problem text
);
create index on public.event_reports (event_id);

-- When reports came, for the hourly limit, without anything about them. Closing
-- a report must not make room for another email.
create table public.accepted_reports (
  accepted_at timestamptz not null default now()
);

-- Only totals. Nothing here says who it was.
create table public.daily_counts (
  -- In Sofia.
  day date not null,
  kind text not null check (kind in ('visit', 'view', 'click')),
  amount integer not null,
  primary key (day, kind)
);

alter table public.event_reports enable row level security;
alter table public.accepted_reports enable row level security;
alter table public.daily_counts enable row level security;
-- Supabase's default rights differ between projects.
revoke all
  on public.event_reports, public.accepted_reports, public.daily_counts
  from public, anon, authenticated, service_role;

-- Stores a report about a public event. Returns `stored`, also for a repeat and
-- when three about the event are open already; `not_found`; or `too_many` if 20
-- came within the last hour. A message of an error never holds what was sent.
create function public.report_event(
  site_key text,
  wanted_id uuid,
  kind text,
  message text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.check_site_key(site_key);
  if (
    report_event.kind in ('time', 'place', 'price', 'cancelled', 'other')
  ) is not true then
    raise exception 'kind isn''t one that is offered' using errcode = '22023';
  end if;
  if report_event.message !~ '\S' or char_length(report_event.message) > 500 then
    raise exception 'message must have 1 to 500 characters, or be null'
      using errcode = '22023';
  end if;
  -- The access rule for events doesn't apply to the owner's rights.
  if not exists (
    select from public.events as e
    where e.id = wanted_id and e.is_published
      and (e.source is null or public.source_is_shown(e.source))
  ) then
    return 'not_found';
  end if;

  -- So that two at once can't pass the limits.
  perform pg_advisory_xact_lock(hashtextextended('report_event', 0));
  if exists (
    select from public.event_reports as r
    where r.event_id = wanted_id and r.kind = report_event.kind
      and r.message is not distinct from report_event.message
  ) or (
    select count(*) from public.event_reports as r where r.event_id = wanted_id
  ) >= 3 then
    return 'stored';
  end if;
  delete from public.accepted_reports as a
    where a.accepted_at <= now() - interval '1 hour';
  if (select count(*) from public.accepted_reports) >= 20 then
    return 'too_many';
  end if;
  insert into public.accepted_reports default values;
  insert into public.event_reports (event_id, kind, message)
    values (wanted_id, report_event.kind, report_event.message);
  return 'stored';
end
$$;

-- Hands out the emails about reports that are due, as `take_due_alerts()` does.
-- A function of its own: a site from before it would send them as something else.
create function public.take_due_reports(site_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- As in `take_due_emails()`.
  pauses constant interval[] :=
    array['5 minutes', '15 minutes', '1 hour', '4 hours', '12 hours'];
  reports jsonb;
begin
  perform public.check_site_key(site_key);
  with due as materialized (
    select r.id from public.event_reports as r
    where r.sent_at is null and r.next_attempt_at <= now()
    order by r.reported_at, r.id
    limit 10
    for update skip locked
  ), taken as (
    update public.event_reports as r
      set attempts = r.attempts + 1,
        next_attempt_at =
          now() + coalesce(pauses[r.attempts + 1], interval '24 hours')
      from due
      where r.id = due.id
      returning r.*
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'kind', 'report',
        'attempt', t.attempts,
        'problem', t.kind,
        'message', t.message,
        'event_id', t.event_id,
        'title', e.title,
        'organiser_url', e.organiser_url
      )
      order by t.reported_at, t.id
    ),
    '[]'
  )
  into reports
  from taken as t join public.events as e on e.id = t.event_id;
  return reports;
end
$$;

-- Stores what became of a try, like `record_alert_result()`.
create function public.record_report_result(
  site_key text,
  report_id uuid,
  was_sent boolean,
  problem text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.check_site_key(site_key);
  update public.event_reports as r
    set sent_at = case when was_sent then now() end,
      last_problem = case
        when was_sent then null
        when problem ~ '^[a-z0-9_]{1,40}$' then problem
        else 'unknown'
      end
    where r.id = report_id and r.sent_at is null;
end
$$;

-- Adds one to today's total of each kind.
create function public.count_visits(site_key text, kinds text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.check_site_key(site_key);
  if (kinds <@ array['visit', 'view', 'click']) is not true then
    raise exception 'kinds has one that isn''t counted' using errcode = '22023';
  end if;
  insert into public.daily_counts as c (day, kind, amount)
    select distinct (now() at time zone 'Europe/Sofia')::date, k, 1
    from unnest(kinds) as k
    -- Two at once then wait for each other in the same order.
    order by k
    on conflict (day, kind) do update set amount = c.amount + 1;
end
$$;

-- For the admin: the open reports, the oldest first, and the totals of the last
-- 7 and 30 days with today.
create function public.admin_site_use()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today constant date := (now() at time zone 'Europe/Sofia')::date;
begin
  perform public.check_admin();
  return jsonb_build_object(
    'reports', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'event_id', r.event_id,
            'title', e.title,
            'kind', r.kind,
            'message', r.message,
            'reported_at', r.reported_at
          )
          order by r.reported_at, r.id
        ),
        '[]'
      )
      from public.event_reports as r
      join public.events as e on e.id = r.event_id
    ),
    'counts', (
      select jsonb_object_agg(period.name, totals.of_kinds)
      from (values ('week', 7), ('month', 30)) as period (name, days)
      cross join lateral (
        select jsonb_object_agg(k.kind, coalesce((
          select sum(c.amount) from public.daily_counts as c
          where c.kind = k.kind and c.day > today - period.days
        ), 0)) as of_kinds
        from unnest(array['visit', 'view', 'click']) as k (kind)
      ) as totals
    )
  );
end
$$;

create function public.admin_close_report(report_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.check_admin();
  delete from public.event_reports as r where r.id = report_id;
  return 'done';
end
$$;

create function public.delete_old_reports()
returns void
language sql
set search_path = ''
as $$
  delete from public.event_reports as r
  where r.reported_at <= now() - interval '90 days'
$$;

-- For the daily check, as before, and now also the emails about reports.
create or replace function public.waiting_too_long()
returns table (
  emails_waiting integer,
  events_waiting integer,
  has_site_key boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (
      select count(*)::integer from public.event_emails as m
      where m.sent_at is null
        and m.created_at < now() - interval '6 hours'
        -- The others are dropped when the site next asks.
        and (m.kind <> 'review' or public.event_is_waiting(m.event_id))
    ) + (
      select count(*)::integer from public.event_reports as r
      where r.sent_at is null
        and r.reported_at < now() - interval '6 hours'
    ),
    (
      select count(*)::integer from public.event_submissions as s
      where s.submitted_at < now() - interval '6 hours'
        and public.event_is_waiting(s.event_id)
    ),
    exists (select from public.site_keys)
$$;

revoke all on function
  public.upcoming_event_ids(timestamptz),
  public.report_event(text, uuid, text, text),
  public.take_due_reports(text),
  public.record_report_result(text, uuid, boolean, text),
  public.count_visits(text, text[]),
  public.admin_site_use(),
  public.admin_close_report(uuid),
  public.delete_old_reports()
  from public, anon, authenticated, service_role;
grant execute on function
  public.upcoming_event_ids(timestamptz),
  public.report_event(text, uuid, text, text),
  public.take_due_reports(text),
  public.record_report_result(text, uuid, boolean, text),
  public.count_visits(text, text[])
  to anon;
grant execute on function
  public.admin_site_use(),
  public.admin_close_report(uuid)
  to authenticated;

-- Every day at 03:00 UTC, after the old blocks.
select cron.schedule(
  'delete-old-reports',
  '0 3 * * *',
  'select public.delete_old_reports()'
);
