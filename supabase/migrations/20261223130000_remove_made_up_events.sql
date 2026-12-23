-- From here on the site shows real events only. Earlier deployments loaded the
-- made-up ones from `supabase/seed.sql`, which gives all of them IDs that start
-- like this. Their performances go with them.
delete from public.events where id::text like '5eed0000-0000-4000-8000-%';
