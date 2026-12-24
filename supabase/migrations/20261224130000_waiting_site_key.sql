-- For the daily check outside the site, as before: how many emails, and how many
-- events that wait for a decision, are older than 6 hours. Instead of
-- `any_email_sent` it now has `has_site_key`, whether the site has its email
-- settings: a deployment stores the key, or deletes it, together with them. An
-- email that was sent once, or never, doesn't tell that.
drop function public.waiting_too_long();

create function public.waiting_too_long()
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
    ),
    (
      select count(*)::integer from public.event_submissions as s
      where s.submitted_at < now() - interval '6 hours'
        and public.event_is_waiting(s.event_id)
    ),
    exists (select from public.site_keys)
$$;

-- Supabase's default rights include visitors, so each role is named. The daily
-- check has the collection's role.
revoke all on function public.waiting_too_long()
  from public, anon, authenticated, service_role;
grant execute on function public.waiting_too_long() to service_role;
