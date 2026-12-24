-- The address that the signed-in organiser proved, in small letters. Raises
-- 42501 for everybody else. Each function for organisers calls it first.
--
-- Being signed in isn't enough. Through Supabase's public address anyone can
-- make an account with a password for an address that isn't theirs, and its real
-- owner may confirm it later. So only a session that began with a code from an
-- email counts. The session must still be there, because a token works for an
-- hour more after signing out.
create function public.organiser_email()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  proved text;
begin
  select lower(u.email) into proved
  from auth.users as u
  join auth.sessions as s on s.user_id = u.id
  where u.id = auth.uid()
    and u.email_confirmed_at is not null
    and s.id::text = auth.jwt() ->> 'session_id'
    and auth.jwt() -> 'amr' @> '[{"method": "otp"}]';
  if proved is null then
    raise exception 'Only for organisers who signed in with a code'
      using errcode = '42501';
  end if;
  return proved;
end
$$;

-- The events that were sent from the organiser's address, the latest date first.
-- `state` is `waiting`, `published`, `refused`, `over`, or `hidden` if it was
-- published before. `starts_at` is the next date, or the last one if all have
-- passed. A row lasts as long as who sent it: `delete_old_submissions()`.
create function public.my_events()
returns table (
  event_id uuid,
  title text,
  state text,
  refusal_reason text,
  starts_at timestamptz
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
        when e.is_published then 'published'
        when s.decision = 'approved' then 'hidden'
        else 'waiting'
      end,
      s.refusal_reason,
      coalesce(dates.next_start, dates.last_start)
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
    where lower(s.contact_email) = my_email
    order by dates.last_start desc nulls last, e.id;
end
$$;

-- Deletes the organiser's account, who sent each of their events, and the events
-- that aren't published. Published ones stay, and nobody knows who sent them.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  my_email constant text := public.organiser_email();
begin
  -- Who sent them goes with the events. The events come first, as in
  -- `decide_submission_as_admin()`, so that the two can't block each other.
  delete from public.events as e
    using public.event_submissions as s
    where s.event_id = e.id
      and lower(s.contact_email) = my_email
      and not e.is_published;
  delete from public.event_submissions as s
    where lower(s.contact_email) = my_email;
  -- Its sessions go with it.
  delete from auth.users as u where u.id = auth.uid();
end
$$;

-- The sign-in service writes each address into a log of its own, and leaves it
-- there when the account goes. This removes it, however the account is deleted.
create function public.forget_deleted_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from auth.audit_log_entries as l
  where old.id::text in (l.payload ->> 'actor_id', l.payload -> 'traits' ->> 'user_id')
    or lower(old.email) in (
      lower(l.payload ->> 'actor_username'),
      lower(l.payload -> 'traits' ->> 'user_email')
    );
  return null;
end
$$;

create trigger forget_deleted_account
  after delete on auth.users
  for each row execute function public.forget_deleted_account();

-- Deletes accounts that weren't used for 24 months, and addresses that nobody
-- confirmed within a day. Events stay as they are. The sign-in service's own log
-- is kept for 30 days: it also names people whose account is still there.
create function public.delete_old_accounts()
returns void
language sql
set search_path = ''
as $$
  delete from auth.users as u
  where (
    u.email_confirmed_at is null
    and u.created_at <= now() - interval '1 day'
  ) or greatest(
    u.created_at,
    u.last_sign_in_at,
    -- It moves with every renewal of the session.
    (select max(s.updated_at) from auth.sessions as s where s.user_id = u.id)
  ) <= now() - interval '24 months';

  delete from auth.audit_log_entries as l
  where l.created_at <= now() - interval '30 days'
$$;

-- Supabase's default rights differ between projects, so each role is named.
revoke all on function
  public.organiser_email(),
  public.my_events(),
  public.delete_my_account(),
  public.forget_deleted_account(),
  public.delete_old_accounts()
  from public, anon, authenticated, service_role;
grant execute on function public.my_events(), public.delete_my_account()
  to authenticated;

-- Every day at 02:40 UTC, after the old submissions.
select cron.schedule(
  'delete-old-accounts',
  '40 2 * * *',
  'select public.delete_old_accounts()'
);
