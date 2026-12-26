-- The list now asks event_state(), as my_event() does. The site before this one
-- keeps working, as nothing that it sees changes: withdrawn events aren't
-- listed, and a sent event has no source, so it can't be 'sourceOff'.
create or replace function public.my_events()
returns table(
  event_id uuid,
  title text,
  category text,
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
      e.category,
      public.event_state(e.id),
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
