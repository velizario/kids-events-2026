-- As before, and tells the kind of each event, for its drawing. The site before
-- this one ignores the new column.
drop function public.my_events();
create function public.my_events()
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

-- Making a function anew gives it back the rights that everybody has.
revoke all on function public.my_events()
  from public, anon, authenticated, service_role;
grant execute on function public.my_events() to authenticated;
