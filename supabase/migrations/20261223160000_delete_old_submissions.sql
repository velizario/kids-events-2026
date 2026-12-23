-- Deletes who sent an event 30 days after the event's last date, as the privacy
-- notice promises. An event that is still unpublished then goes too. Events
-- without a row in `event_submissions` are out of reach: collected ones, and
-- those typed in by hand.
create function public.delete_old_submissions()
returns void
language sql
set search_path = ''
as $$
  with due as (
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

-- Only its owner may run it, and the job below runs as the owner.
revoke all on function public.delete_old_submissions()
  from public, anon, authenticated, service_role;

-- Supabase itself gives `postgres` the rights to plan jobs with it.
create extension if not exists pg_cron with schema pg_catalog;

-- Every day at 02:30 UTC. A job of this name is replaced, not added again.
select cron.schedule(
  'delete-old-submissions',
  '30 2 * * *',
  'select public.delete_old_submissions()'
);
