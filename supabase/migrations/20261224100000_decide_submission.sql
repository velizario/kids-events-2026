-- What was decided on a sent event. All three stay empty while it waits.
-- As before, the table has no rules of its own, also not for these: Postgres
-- writes a record that breaks one into its log, with the sender's email and the
-- reason. `decide_submission_as_admin()` is the only one to write them.
alter table public.event_submissions
  add column decision text,
  add column decided_at timestamptz,
  add column refusal_reason text;

-- The secret key with which the site proves itself, as its SHA-256. The key
-- itself is never here. Without a row no key works.
create table public.site_keys (
  -- Allows one row at most.
  is_only boolean primary key default true check (is_only),
  key_hash bytea not null
);

alter table public.site_keys enable row level security;
-- Supabase's default rights differ between projects.
revoke all on public.site_keys from public, anon, authenticated, service_role;

-- Stores the SHA-256 of the site's key, as 64 hexadecimal digits, in place of
-- the one before. Whoever makes the key takes care that it is long and random:
-- the database never sees it.
create function public.set_site_key(key_hash text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- The message doesn't repeat the value: it could be the key by mistake.
  if (set_site_key.key_hash ~* '^[0-9a-f]{64}$') is not true then
    raise exception 'key_hash must be 64 hexadecimal digits'
      using errcode = '22023';
  end if;
  insert into public.site_keys as k (key_hash)
    values (decode(set_site_key.key_hash, 'hex'))
    on conflict (is_only) do update set key_hash = excluded.key_hash;
end
$$;

-- Raises 42501 unless this is the site's key. Each function that takes the key
-- calls it first. No key at all fits no row, so it is refused too.
create function public.check_site_key(site_key text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not exists (
    select from public.site_keys as k
    where k.key_hash = sha256(convert_to(site_key, 'UTF8'))
  ) then
    raise exception 'The site''s key is missing or wrong'
      using errcode = '42501';
  end if;
end
$$;

-- Whether an event has no performance that is still to end, or to start if its
-- end isn't known: the same rule as in `event_details`.
create function public.event_is_over(wanted_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select not exists (
    select from public.event_performances as p
    where p.event_id = wanted_id and coalesce(p.ends_at, p.starts_at) > now()
  )
$$;

-- A sent event for the page on which the admin decides: what `event_details`
-- gives, but with all performances, and `contact_email`, `decision`,
-- `refusal_reason` and `is_over`. Null if nobody sent such an event.
create function public.submission_for_review(site_key text, wanted_id uuid)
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
      'is_over', public.event_is_over(e.id)
    )
    from public.event_submissions as s
    join public.events as e on e.id = s.event_id
    -- The owner's rights apply here, so it finds unpublished events too.
    cross join public.event_details(e.id, '-infinity') as d
    where s.event_id = wanted_id
  );
end
$$;

-- Publishes a sent event (`approved`) or refuses it (`refused`), with an
-- optional reason for the sender. For the administrator, who needs no key.
-- Returns `decided`; `already_approved` or `already_refused`, because the first
-- decision stands; `over` if an event to publish has no date left; or
-- `not_found`, also for an event that nobody sent.
--
-- Anything invalid raises 22023 with a message that doesn't repeat the value.
create function public.decide_submission_as_admin(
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
  -- in a statement of its own, which sees what the one before has stored.
  -- `delete_old_submissions()` removes the submission first and the event
  -- second. So the two can block each other, but only if an event over 30 days
  -- old is refused at 02:30 UTC. Postgres then stops one of them, which can be
  -- repeated.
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
  if verdict = 'approved' then
    update public.events as e set is_published = true where e.id = wanted_id;
  end if;
  return 'decided';
end
$$;

-- The same for the site, which proves itself with its key.
create function public.decide_submission(
  site_key text,
  wanted_id uuid,
  verdict text,
  reason text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.check_site_key(site_key);
  return public.decide_submission_as_admin(wanted_id, verdict, reason);
end
$$;

-- Supabase's default rights include visitors, so each role is named. The site
-- calls as a visitor; what it may do depends on its key. The other functions
-- are only for the owner, and for the two above, which run with its rights.
revoke all on function
  public.set_site_key(text),
  public.check_site_key(text),
  public.event_is_over(uuid),
  public.submission_for_review(text, uuid),
  public.decide_submission_as_admin(uuid, text, text),
  public.decide_submission(text, uuid, text, text)
  from public, anon, authenticated, service_role;
grant execute on function
  public.submission_for_review(text, uuid),
  public.decide_submission(text, uuid, text, text)
  to anon;
