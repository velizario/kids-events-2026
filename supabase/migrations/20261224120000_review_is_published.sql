-- A sent event for the page on which the admin decides, as before, and now also
-- `is_published`: the administrator can hide an event after it was approved.
-- The rights stay as they are.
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
      'is_published', e.is_published
    )
    from public.event_submissions as s
    join public.events as e on e.id = s.event_id
    -- The owner's rights apply here, so it finds unpublished events too.
    cross join public.event_details(e.id, '-infinity') as d
    where s.event_id = wanted_id
  );
end
$$;
