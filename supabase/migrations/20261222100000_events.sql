create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  area text,
  age_min smallint,
  age_max smallint,
  price_min numeric(8, 2),
  price_max numeric(8, 2),
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.event_performances (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz
);

create index event_performances_starts_at_idx
  on public.event_performances (starts_at);

-- Visitors and signed-in users may only read what is published. Writing fails
-- twice over: they have no right to it and no policy allows it.
alter table public.events enable row level security;
alter table public.event_performances enable row level security;

-- Start from nothing: Supabase's default rights differ between projects.
revoke all on public.events, public.event_performances
  from anon, authenticated, service_role;
grant select on public.events, public.event_performances
  to anon, authenticated;

create policy "Published events are public"
  on public.events for select
  to anon, authenticated
  using (is_published);

-- The inner query obeys the policy above, so it finds only visible events.
create policy "Performances of visible events are public"
  on public.event_performances for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.events
      where events.id = event_performances.event_id
    )
  );
