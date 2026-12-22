-- Lets the site confirm that it can reach the database. Reads no data.
create function public.health_check()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select true $$;

revoke execute on function public.health_check() from public;
grant execute on function public.health_check() to anon, authenticated;
