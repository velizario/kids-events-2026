-- The SHA-256 of the admin's address in small letters. The deployment stores it,
-- because the site alone can't prove who asks.
create table public.site_admins (
  -- Allows one row at most.
  is_only boolean primary key default true check (is_only),
  email_hash bytea not null
);

-- Senders whose events are refused. The reason is what they are told.
create table public.blocked_senders (
  email text primary key check (email = lower(email)),
  reason text not null,
  blocked_at timestamptz not null default now()
);

alter table public.site_admins enable row level security;
alter table public.blocked_senders enable row level security;
-- Supabase's default rights differ between projects.
revoke all on public.site_admins, public.blocked_senders
  from public, anon, authenticated, service_role;

-- Whether a source may be switched on from the admin's page. It follows
-- `permittedOn` in collector/sources.ts; a test compares the two.
alter table public.collection_sources
  add column has_permission boolean not null default false;
update public.collection_sources set has_permission = true
  where name = 'sofia-puppet-theatre';

-- Stores the SHA-256 of the admin's address, as 64 hexadecimal digits, in place
-- of the one before, or none for null.
create function public.set_site_admin(email_hash text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- The message doesn't repeat the value: it could be the address by mistake.
  if set_site_admin.email_hash !~* '^[0-9a-f]{64}$' then
    raise exception 'email_hash must be 64 hexadecimal digits'
      using errcode = '22023';
  end if;
  delete from public.site_admins where is_only;
  if set_site_admin.email_hash is not null then
    insert into public.site_admins (email_hash)
      values (decode(set_site_admin.email_hash, 'hex'));
  end if;
end
$$;

-- Whether this address, in small letters, is the admin's.
create function public.is_admin_email(email text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select from public.site_admins as a
    where a.email_hash = sha256(convert_to(email, 'UTF8'))
  )
$$;

-- Whether the signed-in organiser is the admin. Raises 42501 as
-- `organiser_email()` does.
create function public.is_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return public.is_admin_email(public.organiser_email());
end
$$;

-- Raises 42501 for whoever didn't sign in with a code, and KE003 for whoever
-- did but isn't the admin. Each function for the admin calls it first.
create function public.check_admin()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only for the admin' using errcode = 'KE003';
  end if;
end
$$;

-- `waiting`, `published`, `hidden`, `refused`, `over`, or `sourceOff` for a
-- published event whose source is switched off.
create function public.event_state(wanted_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when s.decision = 'refused' then 'refused'
    when public.event_is_over(e.id) then 'over'
    when e.is_published and e.source is not null
      and not public.source_is_shown(e.source) then 'sourceOff'
    when e.is_published then 'published'
    when s.event_id is not null and s.decision is null then 'waiting'
    else 'hidden'
  end
  from public.events as e
  left join public.event_submissions as s on s.event_id = e.id
  where e.id = wanted_id
$$;

-- What the admin sees first: events that wait, sources and blocked senders.
create function public.admin_overview()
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

-- Finds events by the ID in a text, such as the address of a page, or else by a
-- part of the title. Those still to come are first. It gives one more than the
-- page shows, which then says that there are more.
create function public.admin_find_events(wanted text)
returns table (
  event_id uuid,
  title text,
  state text,
  starts_at timestamptz
)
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
    where case
      when wanted_id is not null then e.id = wanted_id
      -- Not `like`, in which `%` and `_` have a meaning.
      else position(cleaned in lower(e.title)) > 0
    end
    order by dates.next_start nulls last, dates.last_start desc nulls last, e.id
    limit 21;
end
$$;

-- One event for the admin: what `event_details` gives, but with all
-- performances and also if it isn't public. Null if there is none.
create function public.admin_event(wanted_id uuid)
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
        and (s.event_id is null or s.decision is not distinct from 'approved'),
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
    where e.id = wanted_id
  );
end
$$;

-- Hides an event. For the functions below, which have locked it.
create function public.hide_event(wanted_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- Published by hand in Supabase. Without a decision it would wait again.
  update public.event_submissions as s
    set decision = 'approved', decided_at = now()
    from public.events as e
    where s.event_id = wanted_id and s.decision is null
      and e.id = wanted_id and e.is_published;
  if found then
    delete from public.event_emails as m
      where m.event_id = wanted_id and m.kind = 'approved';
  end if;
  update public.events as e set is_published = false where e.id = wanted_id;
end
$$;

-- Hides an event or shows it again. Returns `done`, also if it was so already;
-- `source_off` for one that is shown, but not public before its source is on;
-- `waiting` or `refused` for an event to show that was never approved; or
-- `not_found`.
create function public.admin_show_event(wanted_id uuid, is_shown boolean)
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
  if not found then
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

-- Blocks whoever sent an event, refuses what waits from there, and hides what
-- is public if asked to. The reason is for the sender. Returns `done`, also if
-- the sender was blocked already; `no_sender` if nobody knows who sent it; or
-- `own_address` for the admin's own.
create function public.admin_block_sender(
  wanted_id uuid,
  hide_events boolean,
  reason text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  sender text;
  sent_id uuid;
begin
  perform public.check_admin();
  if (reason ~ '\S' and char_length(reason) <= 500) is not true then
    raise exception 'reason must have 1 to 500 characters'
      using errcode = '22023';
  end if;
  -- As in `submit_event()`, so that no event of this sender comes in meanwhile.
  perform pg_advisory_xact_lock(hashtextextended('submit_event', 0));

  select lower(s.contact_email) into sender
    from public.event_submissions as s where s.event_id = wanted_id;
  if sender is null then
    return 'no_sender';
  end if;
  if public.is_admin_email(sender) then
    return 'own_address';
  end if;

  insert into public.blocked_senders (email, reason)
    values (sender, admin_block_sender.reason)
    on conflict (email) do nothing;
  for sent_id in
    select s.event_id from public.event_submissions as s
    where lower(s.contact_email) = sender
    order by s.event_id
  loop
    if public.event_is_waiting(sent_id) then
      -- It changes nothing if somebody decided just now.
      perform public.decide_submission_as_admin(
        sent_id, 'refused', admin_block_sender.reason
      );
    end if;
    if hide_events then
      perform from public.events as e where e.id = sent_id for update;
      perform public.hide_event(sent_id)
        from public.events as e where e.id = sent_id and e.is_published;
    end if;
  end loop;
  return 'done';
end
$$;

-- Ends a block. What was refused or hidden stays so, but can be sent again.
create function public.admin_unblock_sender(blocked_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.check_admin();
  delete from public.blocked_senders as b where b.email = lower(blocked_email);
  return 'done';
end
$$;

-- Switches a source on or off. Returns `done`, `not_found`, or `no_permission`
-- for one to switch on that hasn't agreed.
create function public.admin_switch_source(source text, is_on boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_permitted boolean;
begin
  perform public.check_admin();
  select c.has_permission into is_permitted
    from public.collection_sources as c
    where c.name = admin_switch_source.source
    for update;
  if not found then
    return 'not_found';
  end if;
  if is_on is true and not is_permitted then
    return 'no_permission';
  end if;
  update public.collection_sources as c set is_enabled = is_on is true
    where c.name = admin_switch_source.source;
  return 'done';
end
$$;

-- Refuses what comes from a blocked sender before it is stored. The trigger
-- that plans emails then tells the sender, and not the admin.
create function public.refuse_blocked_sender()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  told text;
begin
  select b.reason into told from public.blocked_senders as b
    where b.email = lower(new.contact_email);
  if found then
    new.decision := 'refused';
    new.decided_at := now();
    new.refusal_reason := told;
  end if;
  return new;
end
$$;

create trigger refuse_blocked_sender
  before insert on public.event_submissions
  for each row execute function public.refuse_blocked_sender();

-- A blocked address gets at most one email a day about what was refused at once:
-- anyone can type it into the form, and it may belong to somebody else.
create function public.tell_blocked_sender_once_a_day()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select from public.event_submissions as s
    join public.event_submissions as earlier
      on lower(earlier.contact_email) = lower(s.contact_email)
      and earlier.decided_at = earlier.submitted_at
    join public.event_emails as m
      on m.event_id = earlier.event_id and m.kind = 'refused'
      and m.created_at > now() - interval '24 hours'
    -- Only the trigger above decides at the very moment of sending.
    where s.event_id = new.event_id and s.decided_at = s.submitted_at
  ) then
    return null;
  end if;
  return new;
end
$$;

create trigger tell_blocked_sender_once_a_day
  before insert on public.event_emails
  for each row when (new.kind = 'refused')
  execute function public.tell_blocked_sender_once_a_day();

-- Without this, `submit_event()` would take an event that the block refused for
-- a repeat, so that an honest sender could never send it again.
create function public.allow_refused_by_block_again()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.event_submissions as s
    set fingerprint = sha256(s.fingerprint || uuid_send(s.event_id))
    where lower(s.contact_email) = old.email
      and s.decision = 'refused' and s.refusal_reason = old.reason;
  return null;
end
$$;

create trigger allow_refused_by_block_again
  after delete on public.blocked_senders
  for each row execute function public.allow_refused_by_block_again();

create function public.delete_old_blocks()
returns void
language sql
set search_path = ''
as $$
  delete from public.blocked_senders as b
  where b.blocked_at <= now() - interval '12 months'
$$;

revoke all on function
  public.set_site_admin(text),
  public.is_admin_email(text),
  public.is_admin(),
  public.check_admin(),
  public.event_state(uuid),
  public.admin_overview(),
  public.admin_find_events(text),
  public.admin_event(uuid),
  public.hide_event(uuid),
  public.admin_show_event(uuid, boolean),
  public.admin_block_sender(uuid, boolean, text),
  public.admin_unblock_sender(text),
  public.admin_switch_source(text, boolean),
  public.refuse_blocked_sender(),
  public.tell_blocked_sender_once_a_day(),
  public.allow_refused_by_block_again(),
  public.delete_old_blocks()
  from public, anon, authenticated, service_role;
grant execute on function
  public.is_admin(),
  public.admin_overview(),
  public.admin_find_events(text),
  public.admin_event(uuid),
  public.admin_show_event(uuid, boolean),
  public.admin_block_sender(uuid, boolean, text),
  public.admin_unblock_sender(text),
  public.admin_switch_source(text, boolean)
  to authenticated;

-- Every day at 02:50 UTC, after the old accounts.
select cron.schedule(
  'delete-old-blocks',
  '50 2 * * *',
  'select public.delete_old_blocks()'
);
