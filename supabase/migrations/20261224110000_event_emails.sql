-- Emails about sent events, kept until the email service has accepted them:
-- `review` tells the admin about an event that waits, `approved` and `refused`
-- tell its sender the result. No address and no text is in here; both are read
-- when an email is sent. An email goes with the submission, so a sender whose
-- address was deleted gets nothing.
create table public.event_emails (
  -- Also tells the email service when a try repeats an earlier one.
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null
    references public.event_submissions (event_id) on delete cascade,
  kind text not null check (kind in ('review', 'approved', 'refused')),
  created_at timestamptz not null default now(),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  -- A short code for why the last try failed.
  last_problem text,
  unique (event_id, kind)
);

alter table public.event_emails enable row level security;
-- Supabase's default rights differ between projects.
revoke all on public.event_emails from public, anon, authenticated, service_role;

-- Whether a sent event still waits for a decision that makes a difference: it
-- isn't decided, not published by the administrator by hand, and not over.
create function public.event_is_waiting(wanted_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select from public.event_submissions as s
    join public.events as e on e.id = s.event_id
    where s.event_id = wanted_id
      and s.decision is null
      and not e.is_published
      and not public.event_is_over(e.id)
  )
$$;

-- Plans the email that a new submission or its decision calls for, in the same
-- step. It runs with the rights of whoever writes, which only the owner can.
create function public.add_due_email()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.event_emails (event_id, kind)
    values (new.event_id, coalesce(new.decision, 'review'))
    on conflict (event_id, kind) do nothing;
  return null;
end
$$;

create trigger add_review_email
  after insert on public.event_submissions
  for each row execute function public.add_due_email();

create trigger add_result_email
  after update of decision on public.event_submissions
  for each row when (old.decision is null and new.decision is not null)
  execute function public.add_due_email();

-- Events that wait already.
insert into public.event_emails (event_id, kind)
  select s.event_id, 'review' from public.event_submissions as s
  where public.event_is_waiting(s.event_id);

-- Hands out the emails that are due, at most 10, the oldest first:
--   [{ id, kind: "review", attempt, event_id, event }, ...]
--   [{ id, kind: "approved" or "refused", attempt, event_id, title,
--      refusal_reason, to }, ...]
-- `event` is what `submission_for_review` gives, without the sender's email.
--
-- The next try is planned here already, so a run that dies loses nothing.
-- `record_email_result()` ends the tries.
create function public.take_due_emails(site_key text)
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
        'event_id', t.event_id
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

-- Stores what became of a try. A sent email stays sent, whatever comes later.
-- `problem` is a short code. Anything else could hold an address, so it is
-- stored as `unknown`, without an error that would repeat it in a log.
create function public.record_email_result(
  site_key text,
  email_id uuid,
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

  if was_sent then
    update public.event_emails as m
      set sent_at = now(), last_problem = null
      where m.id = email_id and m.sent_at is null;
  else
    update public.event_emails as m
      set last_problem = case
        when problem ~ '^[a-z0-9_]{1,40}$' then problem else 'unknown'
      end
      where m.id = email_id and m.sent_at is null;
  end if;
end
$$;

-- For the daily check outside the site: how many emails, and how many events
-- that wait for a decision, are older than 6 hours. `any_email_sent` tells
-- whether the site has ever sent one, as far as that is still stored.
create function public.waiting_too_long()
returns table (
  emails_waiting integer,
  events_waiting integer,
  any_email_sent boolean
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
    ),
    (
      select count(*)::integer from public.event_submissions as s
      where s.submitted_at < now() - interval '6 hours'
        and public.event_is_waiting(s.event_id)
    ),
    exists (select from public.event_emails as m where m.sent_at is not null)
$$;

-- Supabase's default rights include visitors, so each role is named. The site
-- calls as a visitor, with its key. The daily check has the collection's role.
revoke all on function
  public.event_is_waiting(uuid),
  public.add_due_email(),
  public.take_due_emails(text),
  public.record_email_result(text, uuid, boolean, text),
  public.waiting_too_long()
  from public, anon, authenticated, service_role;
grant execute on function
  public.take_due_emails(text),
  public.record_email_result(text, uuid, boolean, text)
  to anon;
grant execute on function public.waiting_too_long() to service_role;
