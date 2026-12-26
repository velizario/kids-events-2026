-- Made by `npm run db:schema` from the local database. Never edit it by hand:
-- the migrations in supabase/migrations/ are the source. To change a function,
-- copy its current version from here, not from an old migration.
-- Not in here: the daily jobs and the trigger on auth.users.

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE OR REPLACE FUNCTION "public"."add_due_email"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  insert into public.event_emails (event_id, kind)
    values (new.event_id, coalesce(new.decision, 'review'))
    on conflict (event_id, kind) do nothing;
  return null;
end
$$;


ALTER FUNCTION "public"."add_due_email"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_block_sender"("wanted_id" "uuid", "hide_events" boolean, "reason" "text") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  sender text;
  sent_id uuid;
begin
  perform public.check_admin();
  if (reason ~ '\S' and char_length(reason) <= 500) is not true then
    raise exception 'reason must have 1 to 500 characters'
      using errcode = '22023';
  end if;
  -- As in `submit_event()`, so that no event of this sender comes in meanwhile.
  perform pg_advisory_xact_lock(hashtextextended('submit_event', 0));

  select lower(s.contact_email) into sender
    from public.event_submissions as s where s.event_id = wanted_id;
  if sender is null then
    return 'no_sender';
  end if;
  if public.is_admin_email(sender) then
    return 'own_address';
  end if;

  insert into public.blocked_senders (email, reason)
    values (sender, admin_block_sender.reason)
    on conflict (email) do nothing;
  for sent_id in
    select s.event_id from public.event_submissions as s
    where lower(s.contact_email) = sender
    order by s.event_id
  loop
    if public.event_is_waiting(sent_id) then
      -- It changes nothing if somebody decided just now.
      perform public.decide_submission_as_admin(
        sent_id, 'refused', admin_block_sender.reason
      );
    end if;
    if hide_events then
      perform from public.events as e where e.id = sent_id for update;
      perform public.hide_event(sent_id)
        from public.events as e where e.id = sent_id and e.is_published;
    end if;
  end loop;
  return 'done';
end
$$;


ALTER FUNCTION "public"."admin_block_sender"("wanted_id" "uuid", "hide_events" boolean, "reason" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_close_report"("report_id" "uuid") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  perform public.check_admin();
  delete from public.event_reports as r where r.id = report_id;
  return 'done';
end
$$;


ALTER FUNCTION "public"."admin_close_report"("report_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_event"("wanted_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  perform public.check_admin();
  return (
    select to_jsonb(d) || jsonb_build_object(
      'state', public.event_state(e.id),
      'is_published', e.is_published,
      -- Hidden, also if it is over: what never was approved can't be shown.
      'can_show', not e.is_published
        and (s.event_id is null or s.decision is not distinct from 'approved')
        and s.changes_event is null,
      'source', e.source,
      -- Null for a collected event, and once the sender's address was deleted.
      'contact_email', s.contact_email,
      'is_sender_blocked', exists (
        select from public.blocked_senders as b
        where b.email = lower(s.contact_email)
      )
    )
    from public.events as e
    -- The owner's rights apply here, so it finds unpublished events too.
    cross join public.event_details(e.id, '-infinity') as d
    left join public.event_submissions as s on s.event_id = e.id
    where e.id = wanted_id and not public.is_put_away(e.id)
  );
end
$$;


ALTER FUNCTION "public"."admin_event"("wanted_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_find_events"("wanted" "text") RETURNS TABLE("event_id" "uuid", "title" "text", "state" "text", "starts_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  cleaned constant text := lower(btrim(wanted));
  wanted_id constant uuid := substring(
    cleaned from
    '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
  )::uuid;
begin
  perform public.check_admin();
  if (cleaned <> '') is not true then
    return;
  end if;
  return query
    select
      e.id,
      e.title,
      public.event_state(e.id),
      coalesce(dates.next_start, dates.last_start)
    from public.events as e
    cross join lateral (
      select
        min(p.starts_at) filter (
          where coalesce(p.ends_at, p.starts_at) > now()
        ) as next_start,
        max(p.starts_at) as last_start
      from public.event_performances as p
      where p.event_id = e.id
    ) as dates
    where not public.is_put_away(e.id) and case
      when wanted_id is not null then e.id = wanted_id
      -- Not `like`, in which `%` and `_` have a meaning.
      else position(cleaned in lower(e.title)) > 0
    end
    order by dates.next_start nulls last, dates.last_start desc nulls last, e.id
    limit 21;
end
$$;


ALTER FUNCTION "public"."admin_find_events"("wanted" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_overview"() RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  perform public.check_admin();
  return jsonb_build_object(
    'waiting', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'event_id', e.id,
            'title', e.title,
            'is_change', s.changes_event is not null,
            'starts_at', (
              select min(p.starts_at) from public.event_performances as p
              where p.event_id = e.id
                and coalesce(p.ends_at, p.starts_at) > now()
            )
          )
          order by s.submitted_at, e.id
        ),
        '[]'
      )
      from public.event_submissions as s
      join public.events as e on e.id = s.event_id
      where public.event_is_waiting(e.id)
    ),
    'sources', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'name', c.name,
            'is_enabled', c.is_enabled,
            'has_permission', c.has_permission,
            'last_success_at', c.last_success_at
          )
          order by c.name
        ),
        '[]'
      )
      from public.collection_sources as c
    ),
    'blocked', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('email', b.email, 'blocked_at', b.blocked_at)
          order by b.blocked_at desc, b.email
        ),
        '[]'
      )
      from public.blocked_senders as b
    )
  );
end
$$;


ALTER FUNCTION "public"."admin_overview"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_show_event"("wanted_id" "uuid", "is_shown" boolean) RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  earlier_decision text;
  was_sent boolean;
  shown_source text;
begin
  perform public.check_admin();
  -- Before the submission, as in `decide_submission_as_admin()`.
  select e.source into shown_source
    from public.events as e where e.id = wanted_id for update;
  if not found or exists (
    select from public.event_submissions as s
    where s.event_id = wanted_id and s.changes_event is not null
  ) then
    return 'not_found';
  end if;
  if is_shown is not true then
    perform public.hide_event(wanted_id);
    return 'done';
  end if;

  select s.decision into earlier_decision
    from public.event_submissions as s where s.event_id = wanted_id;
  was_sent := found;
  if not exists (
    select from public.events as e where e.id = wanted_id and e.is_published
  ) then
    if was_sent and earlier_decision is distinct from 'approved' then
      return coalesce(earlier_decision, 'waiting');
    end if;
    update public.events as e set is_published = true where e.id = wanted_id;
  end if;
  return case
    when shown_source is null or public.source_is_shown(shown_source)
      then 'done'
    else 'source_off'
  end;
end
$$;


ALTER FUNCTION "public"."admin_show_event"("wanted_id" "uuid", "is_shown" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_site_use"() RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  today constant date := (now() at time zone 'Europe/Sofia')::date;
begin
  perform public.check_admin();
  return jsonb_build_object(
    'reports', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'event_id', r.event_id,
            'title', e.title,
            'kind', r.kind,
            'message', r.message,
            'reported_at', r.reported_at
          )
          order by r.reported_at, r.id
        ),
        '[]'
      )
      from public.event_reports as r
      join public.events as e on e.id = r.event_id
    ),
    'counts', (
      select jsonb_object_agg(period.name, totals.of_kinds)
      from (values ('week', 7), ('month', 30)) as period (name, days)
      cross join lateral (
        select jsonb_object_agg(k.kind, coalesce((
          select sum(c.amount) from public.daily_counts as c
          where c.kind = k.kind and c.day > today - period.days
        ), 0)) as of_kinds
        from unnest(array['visit', 'view', 'click']) as k (kind)
      ) as totals
    )
  );
end
$$;


ALTER FUNCTION "public"."admin_site_use"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_switch_source"("source" "text", "is_on" boolean) RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  is_permitted boolean;
begin
  perform public.check_admin();
  select c.has_permission into is_permitted
    from public.collection_sources as c
    where c.name = admin_switch_source.source
    for update;
  if not found then
    return 'not_found';
  end if;
  if is_on is true and not is_permitted then
    return 'no_permission';
  end if;
  update public.collection_sources as c set is_enabled = is_on is true
    where c.name = admin_switch_source.source;
  return 'done';
end
$$;


ALTER FUNCTION "public"."admin_switch_source"("source" "text", "is_on" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_unblock_sender"("blocked_email" "text") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  perform public.check_admin();
  delete from public.blocked_senders as b where b.email = lower(blocked_email);
  return 'done';
end
$$;


ALTER FUNCTION "public"."admin_unblock_sender"("blocked_email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."allow_refused_by_block_again"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  update public.event_submissions as s
    set fingerprint = sha256(s.fingerprint || uuid_send(s.event_id))
    where lower(s.contact_email) = old.email
      and s.decision = 'refused' and s.refusal_reason = old.reason;
  return null;
end
$$;


ALTER FUNCTION "public"."allow_refused_by_block_again"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."allow_sending_again"("sent_id" "uuid") RETURNS "void"
    LANGUAGE "sql"
    SET "search_path" TO ''
    AS $$
  update public.event_submissions as s
    set fingerprint = sha256(s.fingerprint || uuid_send(gen_random_uuid()))
    where s.event_id = sent_id;
$$;


ALTER FUNCTION "public"."allow_sending_again"("sent_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."apply_change"("change_id" "uuid", "changed_event" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  update public.events as e
    set (
      title, category, description, venue, address, area, age_min, age_max,
      price_min, price_max, organiser, organiser_url
    ) = (
      select
        c.title, c.category, c.description, c.venue, c.address, c.area,
        c.age_min, c.age_max, c.price_min, c.price_max, c.organiser,
        c.organiser_url
      from public.events as c where c.id = change_id
    )
    where e.id = changed_event;
  delete from public.event_performances as p where p.event_id = changed_event;
  insert into public.event_performances (event_id, starts_at, ends_at)
    select changed_event, p.starts_at, p.ends_at
    from public.event_performances as p where p.event_id = change_id;
  -- An event like the earlier version is a new one from now on.
  perform public.allow_sending_again(changed_event);
end
$$;


ALTER FUNCTION "public"."apply_change"("change_id" "uuid", "changed_event" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."change_my_event"("wanted_id" "uuid", "submission" "jsonb") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  my_email constant text := public.organiser_email();
  answer text;
begin
  -- Before the event, as in `admin_block_sender()`, so that the two can't block
  -- each other.
  perform pg_advisory_xact_lock(hashtextextended('submit_event', 0));
  if not public.lock_own_event(wanted_id, my_email) then
    return 'not_found';
  end if;
  if public.event_state(wanted_id) <> 'published' then
    return 'not_possible';
  end if;
  -- Whatever was sent along: the address is the proven one.
  begin
    answer := public.store_submission(
      submission || jsonb_build_object('contact_email', my_email), wanted_id
    );
  exception when unique_violation then
    return 'change_waits';
  end;
  return answer;
end
$$;


ALTER FUNCTION "public"."change_my_event"("wanted_id" "uuid", "submission" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_admin"() RETURNS "void"
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
begin
  if not public.is_admin() then
    raise exception 'Only for the admin' using errcode = 'KE003';
  end if;
end
$$;


ALTER FUNCTION "public"."check_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_site_key"("site_key" "text") RETURNS "void"
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
begin
  if not exists (
    select from public.site_keys as k
    where k.key_hash = sha256(convert_to(site_key, 'UTF8'))
  ) then
    raise exception 'The site''s key is missing or wrong'
      using errcode = '42501';
  end if;
end
$$;


ALTER FUNCTION "public"."check_site_key"("site_key" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."count_visits"("site_key" "text", "kinds" "text"[]) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  perform public.check_site_key(site_key);
  if (kinds <@ array['visit', 'view', 'click']) is not true then
    raise exception 'kinds has one that isn''t counted' using errcode = '22023';
  end if;
  insert into public.daily_counts as c (day, kind, amount)
    select distinct (now() at time zone 'Europe/Sofia')::date, k, 1
    from unnest(kinds) as k
    -- Two at once then wait for each other in the same order.
    order by k
    on conflict (day, kind) do update set amount = c.amount + 1;
end
$$;


ALTER FUNCTION "public"."count_visits"("site_key" "text", "kinds" "text"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."decide_submission"("site_key" "text", "wanted_id" "uuid", "verdict" "text", "reason" "text") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  perform public.check_site_key(site_key);
  return public.decide_submission_as_admin(wanted_id, verdict, reason);
end
$$;


ALTER FUNCTION "public"."decide_submission"("site_key" "text", "wanted_id" "uuid", "verdict" "text", "reason" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."decide_submission_as_admin"("wanted_id" "uuid", "verdict" "text", "reason" "text") RETURNS "text"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  -- What JavaScript's trim() removes, as in `submit_event`.
  white_space constant text := E' \t\n\u000B\f\r\u00A0\u1680\u2000\u2001\u2002'
    '\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F'
    '\u3000\uFEFF';
  cleaned_reason text := btrim(replace(reason, E'\r\n', E'\n'), white_space);
  earlier_decision text;
  changed_event uuid;
begin
  if (verdict in ('approved', 'refused')) is not true then
    raise exception 'verdict must be approved or refused'
      using errcode = '22023';
  end if;
  -- `\S` knows a few more kinds of space.
  if cleaned_reason !~ '\S' then
    cleaned_reason := null;
  end if;
  if char_length(cleaned_reason) > 500 then
    raise exception 'reason must have at most 500 characters'
      using errcode = '22023';
  end if;
  if verdict = 'approved' and cleaned_reason is not null then
    raise exception 'reason is only for refusing' using errcode = '22023';
  end if;

  -- Decisions on one event wait for each other here. What was decided is read
  -- in a statement of its own, which sees what the one before has stored. The
  -- event is locked first, as when it is deleted, so that the two can't block
  -- each other.
  -- The event comes before its change, as when an organiser cancels it.
  select s.changes_event into changed_event
    from public.event_submissions as s where s.event_id = wanted_id;
  perform from public.events as e where e.id = changed_event for update;
  perform from public.events as e where e.id = wanted_id for update;

  select coalesce(s.decision, case when e.is_published then 'approved' end)
    into earlier_decision
    from public.event_submissions as s
    join public.events as e on e.id = s.event_id
    where s.event_id = wanted_id;
  if not found then
    return 'not_found';
  end if;
  if earlier_decision is not null then
    return 'already_' || earlier_decision;
  end if;
  if verdict = 'approved' and public.event_is_over(wanted_id) then
    return 'over';
  end if;

  update public.event_submissions as s
    set decision = verdict, decided_at = now(), refusal_reason = cleaned_reason
    where s.event_id = wanted_id;
  if changed_event is not null then
    perform public.allow_sending_again(wanted_id);
  end if;
  if verdict = 'approved' then
    if changed_event is null then
      update public.events as e set is_published = true where e.id = wanted_id;
    else
      perform public.apply_change(wanted_id, changed_event);
    end if;
  end if;
  return 'decided';
end
$$;


ALTER FUNCTION "public"."decide_submission_as_admin"("wanted_id" "uuid", "verdict" "text", "reason" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."delete_details_of_change"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  delete from public.events as e where e.id = old.event_id;
  return null;
end
$$;


ALTER FUNCTION "public"."delete_details_of_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."delete_my_account"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."delete_my_account"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."delete_old_accounts"() RETURNS "void"
    LANGUAGE "sql"
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."delete_old_accounts"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."delete_old_blocks"() RETURNS "void"
    LANGUAGE "sql"
    SET "search_path" TO ''
    AS $$
  delete from public.blocked_senders as b
  where b.blocked_at <= now() - interval '12 months'
$$;


ALTER FUNCTION "public"."delete_old_blocks"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."delete_old_reports"() RETURNS "void"
    LANGUAGE "sql"
    SET "search_path" TO ''
    AS $$
  delete from public.event_reports as r
  where r.reported_at <= now() - interval '90 days'
$$;


ALTER FUNCTION "public"."delete_old_reports"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."delete_old_submissions"() RETURNS "void"
    LANGUAGE "sql"
    SET "search_path" TO ''
    AS $$
  with over as (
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
  ), due as (
    select o.event_id from over as o
    union
    select s.event_id
    from public.event_submissions as s
    join over as o on o.event_id = s.changes_event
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


ALTER FUNCTION "public"."delete_old_submissions"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."event_details"("wanted_id" "uuid", "as_of" timestamp with time zone) RETURNS TABLE("event_id" "uuid", "title" "text", "category" "text", "area" "text", "age_min" smallint, "age_max" smallint, "price_min" numeric, "price_max" numeric, "description" "text", "venue" "text", "address" "text", "organiser" "text", "organiser_url" "text", "performances" "jsonb", "last_performance" "jsonb", "checked_at" timestamp with time zone, "unchecked_since" timestamp with time zone, "is_cancelled" boolean)
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select
    e.id,
    e.title,
    e.category,
    e.area,
    e.age_min,
    e.age_max,
    e.price_min,
    e.price_max,
    e.description,
    e.venue,
    e.address,
    e.organiser,
    e.organiser_url,
    coalesce(
      (
        -- Written in UTC by hand, as in `upcoming_event_cards`.
        select jsonb_agg(
          jsonb_build_object(
            'starts_at',
            to_char(p.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
            'ends_at',
            to_char(p.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          )
          order by p.starts_at
        )
        from public.event_performances as p
        where p.event_id = e.id
          -- The same rule as in `upcoming_event_cards`; a test compares them.
          and coalesce(p.ends_at, p.starts_at) > as_of
      ),
      '[]'::jsonb
    ),
    (
      select jsonb_build_object(
        'starts_at',
        to_char(p.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'ends_at',
        to_char(p.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      )
      from public.event_performances as p
      where p.event_id = e.id
      order by p.starts_at desc
      limit 1
    ),
    e.checked_at,
    public.unchecked_since(e.checked_at, as_of),
    e.cancelled_at is not null
  from public.events as e
  where e.id = wanted_id
$$;


ALTER FUNCTION "public"."event_details"("wanted_id" "uuid", "as_of" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."event_is_over"("wanted_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select not exists (
    select from public.event_performances as p
    where p.event_id = wanted_id and coalesce(p.ends_at, p.starts_at) > now()
  )
$$;


ALTER FUNCTION "public"."event_is_over"("wanted_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."event_is_waiting"("wanted_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select exists (
    select from public.event_submissions as s
    join public.events as e on e.id = s.event_id
    where s.event_id = wanted_id
      and s.decision is null
      and not e.is_published
      and not public.event_is_over(e.id)
  )
$$;


ALTER FUNCTION "public"."event_is_waiting"("wanted_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."event_state"("wanted_id" "uuid") RETURNS "text"
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select case
    when s.decision in ('refused', 'withdrawn') then s.decision
    when public.event_is_over(e.id) then 'over'
    when e.is_published and e.source is not null
      and not public.source_is_shown(e.source) then 'sourceOff'
    when e.is_published and e.cancelled_at is not null then 'cancelled'
    when e.is_published then 'published'
    when s.event_id is not null and s.decision is null then 'waiting'
    else 'hidden'
  end
  from public.events as e
  left join public.event_submissions as s on s.event_id = e.id
  where e.id = wanted_id
$$;


ALTER FUNCTION "public"."event_state"("wanted_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."forget_deleted_account"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."forget_deleted_account"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."health_check"() RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$ select true $$;


ALTER FUNCTION "public"."health_check"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."hide_event"("wanted_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  -- Published by hand in Supabase. Without a decision it would wait again.
  update public.event_submissions as s
    set decision = 'approved', decided_at = now()
    from public.events as e
    where s.event_id = wanted_id and s.decision is null
      and e.id = wanted_id and e.is_published;
  if found then
    delete from public.event_emails as m
      where m.event_id = wanted_id and m.kind = 'approved';
  end if;
  update public.events as e set is_published = false where e.id = wanted_id;
end
$$;


ALTER FUNCTION "public"."hide_event"("wanted_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  return public.is_admin_email(public.organiser_email());
end
$$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin_email"("email" "text") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select exists (
    select from public.site_admins as a
    where a.email_hash = sha256(convert_to(email, 'UTF8'))
  )
$$;


ALTER FUNCTION "public"."is_admin_email"("email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_put_away"("wanted_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select exists (
    select from public.event_submissions as s
    where s.event_id = wanted_id and s.decision is not null
      and (s.changes_event is not null or s.decision = 'withdrawn')
  )
$$;


ALTER FUNCTION "public"."is_put_away"("wanted_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."keep_change_unpublished"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if exists (
    select from public.event_submissions as s
    where s.event_id = new.id and s.changes_event is not null
  ) then
    raise exception 'This is a change of another event: decide on it instead'
      using errcode = '22023';
  end if;
  return new;
end
$$;


ALTER FUNCTION "public"."keep_change_unpublished"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."last_change"("wanted_id" "uuid") RETURNS "jsonb"
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select jsonb_build_object(
    'change_state', case
      when last.event_id is null or last.decision = 'approved' then null
      else coalesce(last.decision, 'waiting')
    end,
    'change_refusal_reason', last.refusal_reason
  )
  from (select) as always
  left join lateral (
    select s.event_id, s.decision, s.refusal_reason
    from public.event_submissions as s
    where s.changes_event = wanted_id and s.decision is distinct from 'withdrawn'
    order by s.submitted_at desc, s.event_id
    limit 1
  ) as last on true
$$;


ALTER FUNCTION "public"."last_change"("wanted_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."lock_own_event"("wanted_id" "uuid", "my_email" "text") RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  perform from public.events as e where e.id = wanted_id for update;
  return exists (
    select from public.event_submissions as s
    where s.event_id = wanted_id and lower(s.contact_email) = my_email
      and s.changes_event is null
      and s.decision is distinct from 'withdrawn'
  );
end
$$;


ALTER FUNCTION "public"."lock_own_event"("wanted_id" "uuid", "my_email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."manage_my_event"("wanted_id" "uuid", "step" "text") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  my_email constant text := public.organiser_email();
  state text;
begin
  if (step in ('cancel', 'restore', 'withdraw')) is not true then
    raise exception 'step is unknown' using errcode = '22023';
  end if;
  if not public.lock_own_event(wanted_id, my_email) then
    return 'not_found';
  end if;
  state := public.event_state(wanted_id);

  if step = 'withdraw' then
    return case when public.withdraw_waiting(wanted_id)
      then 'done' else 'not_possible' end;
  end if;
  -- A second tap changes nothing.
  if state = (case step when 'cancel' then 'cancelled' else 'published' end) then
    return 'done';
  end if;
  if state <> (case step when 'cancel' then 'published' else 'cancelled' end) then
    return 'not_possible';
  end if;
  update public.events as e
    set cancelled_at = case when step = 'cancel' then now() end
    where e.id = wanted_id;
  if step = 'cancel' then
    perform public.withdraw_waiting(wanted_id);
  end if;
  return 'done';
end
$$;


ALTER FUNCTION "public"."manage_my_event"("wanted_id" "uuid", "step" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_key"("written" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $_$
  select string_agg(word, '' order by position)
  from regexp_split_to_table(
    lower(written collate "bg-x-icu"), '[^[:alnum:]]+'
  ) with ordinality as words (word, position)
  where word not in (
      '', 'гр', 'град', 'софия', 'ул', 'улица', 'бул', 'булевард', 'пл',
      'площад'
    )
    and word !~ '^1[0-9]{3}$'
$_$;


ALTER FUNCTION "public"."match_key"("written" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."my_event"("wanted_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  my_email constant text := public.organiser_email();
begin
  return (
    select jsonb_build_object(
      'event', to_jsonb(d),
      'state', public.event_state(e.id),
      'refusal_reason', s.refusal_reason
    ) || public.last_change(e.id)
    from public.event_submissions as s
    join public.events as e on e.id = s.event_id
    cross join public.event_details(e.id, now()) as d
    where s.event_id = wanted_id and lower(s.contact_email) = my_email
      and s.changes_event is null
      and s.decision is distinct from 'withdrawn'
  );
end
$$;


ALTER FUNCTION "public"."my_event"("wanted_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."my_events"() RETURNS TABLE("event_id" "uuid", "title" "text", "category" "text", "state" "text", "refusal_reason" "text", "starts_at" timestamp with time zone, "change_state" "text", "change_refusal_reason" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  my_email constant text := public.organiser_email();
begin
  return query
    select
      e.id,
      e.title,
      e.category::text,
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


ALTER FUNCTION "public"."my_events"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."note_source_switched_on"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  new.enabled_at := now();
  return new;
end
$$;


ALTER FUNCTION "public"."note_source_switched_on"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."organiser_email"() RETURNS "text"
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."organiser_email"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."quiet_sources"() RETURNS TABLE("source" "text", "last_success_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select s.name, s.last_success_at
  from public.collection_sources as s
  where s.is_enabled
    -- `greatest` ignores null.
    and greatest(s.last_success_at, s.enabled_at) < now() - interval '36 hours'
  order by s.name
$$;


ALTER FUNCTION "public"."quiet_sources"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."record_alert_result"("site_key" "text", "alert_id" "uuid", "was_sent" boolean, "problem" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
begin
  perform public.check_site_key(site_key);

  if was_sent then
    update public.source_alerts as a
      set sent_at = now(), last_problem = null
      where a.id = alert_id and a.sent_at is null;
  else
    update public.source_alerts as a
      set last_problem = case
        when problem ~ '^[a-z0-9_]{1,40}$' then problem else 'unknown'
      end
      where a.id = alert_id and a.sent_at is null;
  end if;
end
$_$;


ALTER FUNCTION "public"."record_alert_result"("site_key" "text", "alert_id" "uuid", "was_sent" boolean, "problem" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."record_email_result"("site_key" "text", "email_id" "uuid", "was_sent" boolean, "problem" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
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
$_$;


ALTER FUNCTION "public"."record_email_result"("site_key" "text", "email_id" "uuid", "was_sent" boolean, "problem" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."record_report_result"("site_key" "text", "report_id" "uuid", "was_sent" boolean, "problem" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
begin
  perform public.check_site_key(site_key);
  update public.event_reports as r
    set sent_at = case when was_sent then now() end,
      last_problem = case
        when was_sent then null
        when problem ~ '^[a-z0-9_]{1,40}$' then problem
        else 'unknown'
      end
    where r.id = report_id and r.sent_at is null;
end
$_$;


ALTER FUNCTION "public"."record_report_result"("site_key" "text", "report_id" "uuid", "was_sent" boolean, "problem" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."refuse_blocked_sender"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  told text;
begin
  select b.reason into told from public.blocked_senders as b
    where b.email = lower(new.contact_email);
  if found then
    new.decision := 'refused';
    new.decided_at := now();
    new.refusal_reason := told;
  end if;
  return new;
end
$$;


ALTER FUNCTION "public"."refuse_blocked_sender"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."report_event"("site_key" "text", "wanted_id" "uuid", "kind" "text", "message" "text") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  perform public.check_site_key(site_key);
  if (
    report_event.kind in ('time', 'place', 'price', 'cancelled', 'other')
  ) is not true then
    raise exception 'kind isn''t one that is offered' using errcode = '22023';
  end if;
  if report_event.message !~ '\S' or char_length(report_event.message) > 500 then
    raise exception 'message must have 1 to 500 characters, or be null'
      using errcode = '22023';
  end if;
  -- The access rule for events doesn't apply to the owner's rights.
  if not exists (
    select from public.events as e
    where e.id = wanted_id and e.is_published
      and (e.source is null or public.source_is_shown(e.source))
  ) then
    return 'not_found';
  end if;

  -- So that two at once can't pass the limits.
  perform pg_advisory_xact_lock(hashtextextended('report_event', 0));
  if exists (
    select from public.event_reports as r
    where r.event_id = wanted_id and r.kind = report_event.kind
      and r.message is not distinct from report_event.message
  ) or (
    select count(*) from public.event_reports as r where r.event_id = wanted_id
  ) >= 3 then
    return 'stored';
  end if;
  delete from public.accepted_reports as a
    where a.accepted_at <= now() - interval '1 hour';
  if (select count(*) from public.accepted_reports) >= 20 then
    return 'too_many';
  end if;
  insert into public.accepted_reports default values;
  insert into public.event_reports (event_id, kind, message)
    values (wanted_id, report_event.kind, report_event.message);
  return 'stored';
end
$$;


ALTER FUNCTION "public"."report_event"("site_key" "text", "wanted_id" "uuid", "kind" "text", "message" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_site_admin"("email_hash" "text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $_$
begin
  -- The message doesn't repeat the value: it could be the address by mistake.
  if set_site_admin.email_hash !~* '^[0-9a-f]{64}$' then
    raise exception 'email_hash must be 64 hexadecimal digits'
      using errcode = '22023';
  end if;
  delete from public.site_admins where is_only;
  if set_site_admin.email_hash is not null then
    insert into public.site_admins (email_hash)
      values (decode(set_site_admin.email_hash, 'hex'));
  end if;
end
$_$;


ALTER FUNCTION "public"."set_site_admin"("email_hash" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_site_key"("key_hash" "text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $_$
begin
  -- The message doesn't repeat the value: it could be the key by mistake.
  if (set_site_key.key_hash ~* '^[0-9a-f]{64}$') is not true then
    raise exception 'key_hash must be 64 hexadecimal digits'
      using errcode = '22023';
  end if;
  insert into public.site_keys as k (key_hash)
    values (decode(set_site_key.key_hash, 'hex'))
    on conflict (is_only) do update set key_hash = excluded.key_hash;
end
$_$;


ALTER FUNCTION "public"."set_site_key"("key_hash" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."source_is_enabled"("source" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists (
    select from public.collection_sources as s
    where s.name = source and s.is_enabled
  )
$$;


ALTER FUNCTION "public"."source_is_enabled"("source" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."source_is_shown"("source" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select not exists (
    select from public.collection_sources as s
    where s.name = source and not s.is_enabled
  )
$$;


ALTER FUNCTION "public"."source_is_shown"("source" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."store_collection"("collected_source" "text", "from_day" "date", "until_day" "date", "collected_events" "jsonb", "accept_fewer" boolean DEFAULT false) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  period_start timestamptz := from_day::timestamp at time zone 'Europe/Sofia';
  period_end timestamptz := until_day::timestamp at time zone 'Europe/Sofia';
  stored_upcoming integer;
  item jsonb;
  details public.events;
  field text;
  local_time text;
  moment timestamptz;
  item_key text;
  seen_keys text[] := '{}';
  -- The upcoming performances of one event in the input.
  starts timestamptz[];
  stored_id uuid;
  affected integer;
  events_added integer := 0;
  events_changed integer := 0;
  performances_added integer := 0;
  performances_removed integer := 0;
begin
  if coalesce(collected_source, '') !~ '\S' then
    raise exception 'A collection needs a source' using errcode = '22023';
  end if;
  -- `is not true` also refuses a missing day.
  if (from_day < until_day) is not true then
    raise exception 'from_day (%) must be before until_day (%)',
      from_day, until_day using errcode = '22023';
  end if;
  if jsonb_typeof(collected_events) is distinct from 'array' then
    raise exception 'collected_events must be an array' using errcode = '22023';
  end if;

  -- Two collections of one source wait for each other.
  perform pg_advisory_xact_lock(hashtextextended(collected_source, 0));

  -- Locked, so that switching off waits for this collection or stops it.
  if not exists (
    select from public.collection_sources
    where name = collected_source and is_enabled
    for update
  ) then
    raise exception 'The source "%" is switched off', collected_source
      using errcode = 'KE002';
  end if;

  -- Unpublished events count too.
  select count(*) into stored_upcoming
    from public.event_performances as p
    join public.events as e on e.id = p.event_id
    where e.source = collected_source
      and p.starts_at > now()
      and p.starts_at >= period_start and p.starts_at < period_end;

  for item in select value from jsonb_array_elements(collected_events) loop
    item_key := item ->> 'key';
    foreach field in array array[
      'key', 'title', 'category', 'venue', 'address', 'organiser',
      'organiser_url'
    ] loop
      if coalesce(item ->> field, '') !~ '\S' then
        raise exception 'Event "%" has no %', item_key, field
          using errcode = '22023';
      end if;
    end loop;

    if item_key = any (seen_keys) then
      raise exception 'Event "%" is in the collection twice', item_key
        using errcode = '22023';
    end if;
    seen_keys := seen_keys || item_key;

    if jsonb_typeof(item -> 'performances') is distinct from 'array' then
      raise exception 'Event "%" has no list of performances', item_key
        using errcode = '22023';
    end if;

    starts := '{}';
    for local_time in
      select distinct value from jsonb_array_elements_text(item -> 'performances')
    loop
      -- A cast alone would drop a zone without a word, and accept 24:00.
      if (
        local_time
          ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]$'
      ) is not true then
        raise exception 'Event "%": "%" isn''t a time like 2027-01-10T11:00',
          item_key, local_time using errcode = '22023';
      end if;
      if local_time::timestamp < from_day or local_time::timestamp >= until_day
      then
        raise exception 'Event "%": % is outside the period', item_key, local_time
          using errcode = '22023';
      end if;
      moment := local_time::timestamp at time zone 'Europe/Sofia';
      -- Postgres moves a time that the clocks skip, so it comes back changed.
      if moment at time zone 'Europe/Sofia' <> local_time::timestamp then
        raise exception
          'Event "%": % doesn''t exist in Sofia, because the clocks skip it',
          item_key, local_time using errcode = '22023';
      end if;
      if moment > now() then
        starts := starts || moment;
      end if;
    end loop;

    details := jsonb_populate_record(null::public.events, item);

    select id into stored_id from public.events
      where source = collected_source and source_key = item_key;

    begin
      if stored_id is null then
        continue when starts = '{}';

        insert into public.events (
          source, source_key, checked_at, is_published,
          title, category, area, age_min, description,
          venue, address, organiser, organiser_url
        ) values (
          collected_source, item_key, now(), true,
          details.title, details.category, details.area, details.age_min,
          details.description, details.venue, details.address, details.organiser,
          details.organiser_url
        )
        returning id into stored_id;
        events_added := events_added + 1;
      else
        -- `is_published` is the administrator's decision, so it isn't touched.
        update public.events as e set
          title = details.title,
          category = details.category,
          area = details.area,
          age_min = details.age_min,
          description = details.description,
          venue = details.venue,
          address = details.address,
          organiser = details.organiser,
          organiser_url = details.organiser_url
        where e.id = stored_id
          and (
            e.title, e.category, e.area, e.age_min, e.description,
            e.venue, e.address, e.organiser, e.organiser_url
          ) is distinct from (
            details.title, details.category, details.area, details.age_min,
            details.description, details.venue, details.address,
            details.organiser, details.organiser_url
          );
        get diagnostics affected = row_count;
        events_changed := events_changed + affected;

        update public.events set checked_at = now() where id = stored_id;
      end if;
    exception
      -- The table's own message doesn't say which event it was.
      when integrity_constraint_violation then
        raise exception 'Event "%": %', item_key, sqlerrm
          using errcode = sqlstate;
    end;

    insert into public.event_performances (event_id, starts_at)
      select stored_id, unnest(starts)
      on conflict (event_id, starts_at) do nothing;
    get diagnostics affected = row_count;
    performances_added := performances_added + affected;

    delete from public.event_performances
      where event_id = stored_id
        and starts_at > now()
        and starts_at >= period_start and starts_at < period_end
        and starts_at <> all (starts);
    get diagnostics affected = row_count;
    performances_removed := performances_removed + affected;
  end loop;

  -- Events that the source no longer lists stay, so that their address works.
  delete from public.event_performances as p
    using public.events as e
    where e.id = p.event_id
      and e.source = collected_source
      and e.source_key <> all (seen_keys)
      and p.starts_at > now()
      and p.starts_at >= period_start and p.starts_at < period_end;
  get diagnostics affected = row_count;
  performances_removed := performances_removed + affected;

  -- The error undoes the removals above.
  if performances_removed * 2 > stored_upcoming and accept_fewer is not true then
    raise exception 'The collection would remove % of % upcoming performances',
      performances_removed, stored_upcoming using errcode = 'KE001';
  end if;

  -- Only a collection that is stored counts, also one that changed nothing.
  update public.collection_sources set last_success_at = now()
    where name = collected_source;

  return jsonb_build_object(
    'events_added', events_added,
    'events_changed', events_changed,
    'performances_added', performances_added,
    'performances_removed', performances_removed,
    'performances_kept', stored_upcoming - performances_removed
  );
end
$_$;


ALTER FUNCTION "public"."store_collection"("collected_source" "text", "from_day" "date", "until_day" "date", "collected_events" "jsonb", "accept_fewer" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."store_submission"("submission" "jsonb", "changed_event" "uuid") RETURNS "text"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    SET "TimeZone" TO 'UTC'
    AS $_$
declare
  -- What JavaScript's trim() removes, so that the site and this function count
  -- the same characters.
  white_space constant text := E' \t\n\u000B\f\r\u00A0\u1680\u2000\u2001\u2002'
    '\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F'
    '\u3000\uFEFF';
  moment_form constant text :=
    '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:00\.000Z$';
  field text;
  max_length integer;
  is_required boolean;
  content text;
  amount numeric;
  -- The submission with trimmed texts and every key, also those not known.
  cleaned jsonb := '{}';
  details public.events;
  item jsonb;
  item_name text;
  starts_at timestamptz;
  ends_at timestamptz;
  starts timestamptz[] := '{}';
  ends timestamptz[] := '{}';
  sent_fingerprint bytea;
  new_id uuid;
begin
  if jsonb_typeof(submission) is distinct from 'object' then
    raise exception 'The submission must be an object' using errcode = '22023';
  end if;
  if submission - array[
    'title', 'category', 'description', 'venue', 'address', 'area', 'age_min',
    'age_max', 'price_min', 'price_max', 'organiser', 'organiser_url',
    'contact_email', 'performances'
  ] <> '{}' then
    raise exception 'The submission has an unknown key' using errcode = '22023';
  end if;

  for field, max_length, is_required in values
    ('title', 120, true),
    ('category', null, true),
    ('description', 2000, true),
    ('venue', 120, true),
    ('address', 200, true),
    ('area', null, false),
    ('organiser', 120, true),
    ('organiser_url', 500, false),
    ('contact_email', 254, true)
  loop
    if jsonb_typeof(submission -> field) not in ('string', 'null') then
      raise exception '% must be text', field using errcode = '22023';
    end if;
    content := btrim(
      replace(submission ->> field, E'\r\n', E'\n'), white_space
    );
    -- `\S` as in the rules of the table, which know a few more kinds of space.
    if is_required and (content ~ '\S') is not true then
      raise exception '% is missing', field using errcode = '22023';
    end if;
    if char_length(content) > max_length then
      raise exception '% must have at most % characters', field, max_length
        using errcode = '22023';
    end if;
    cleaned := cleaned || jsonb_build_object(field, content);
  end loop;

  if cleaned ->> 'category' not in (
    'theatre', 'workshop', 'concert', 'museum', 'festival', 'sport', 'other'
  ) then
    raise exception 'category is unknown' using errcode = '22023';
  end if;
  -- `AREA_NAMES` in app/domain/event-filters.ts; a test compares the two. Not a
  -- rule of the table, because events from elsewhere can name another area.
  if cleaned ->> 'area' not in (
    'Банкя', 'Витоша', 'Връбница', 'Възраждане', 'Изгрев', 'Илинден', 'Искър',
    'Красна поляна', 'Красно село', 'Кремиковци', 'Лозенец', 'Люлин',
    'Младост', 'Надежда', 'Нови Искър', 'Оборище', 'Овча купел', 'Панчарево',
    'Подуяне', 'Сердика', 'Слатина', 'Средец', 'Студентски', 'Триадица'
  ) then
    raise exception 'area must be a district of Sofia' using errcode = '22023';
  end if;
  if cleaned ->> 'organiser_url' !~ '^https?://\S+$' then
    raise exception 'organiser_url must be an http or https address'
      using errcode = '22023';
  end if;
  if cleaned ->> 'contact_email' !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'contact_email must be an email address'
      using errcode = '22023';
  end if;

  foreach field in array array['age_min', 'age_max', 'price_min', 'price_max']
  loop
    if jsonb_typeof(submission -> field) not in ('number', 'null') then
      raise exception '% must be a number', field using errcode = '22023';
    end if;
    -- Without zeros at the end, so that 7.5 and 7.50 are the same.
    amount := trim_scale((submission ->> field)::numeric);
    if field like 'age%' then
      if amount not between 0 and 12 or amount <> trunc(amount) then
        raise exception '% must be a whole number from 0 to 12', field
          using errcode = '22023';
      end if;
    elsif amount not between 0 and 999999.99 or amount <> round(amount, 2) then
      raise exception
        '% must be an amount from 0 to 999999.99 with at most two decimals',
        field using errcode = '22023';
    end if;
    cleaned := cleaned || jsonb_build_object(field, amount);
  end loop;

  details := jsonb_populate_record(null::public.events, cleaned);
  if details.age_min is null then
    raise exception 'age_min is missing' using errcode = '22023';
  end if;
  if details.age_max < details.age_min then
    raise exception 'age_max must not be below age_min' using errcode = '22023';
  end if;
  -- One price is sent as both.
  if num_nulls(details.price_min, details.price_max) = 1 then
    raise exception 'price_min and price_max must be given together'
      using errcode = '22023';
  end if;
  if details.price_max < details.price_min then
    raise exception 'price_max must not be below price_min'
      using errcode = '22023';
  end if;

  -- `case` makes sure that only a list is counted.
  if (
    case when jsonb_typeof(submission -> 'performances') = 'array'
      then jsonb_array_length(submission -> 'performances') between 1 and 10
    end
  ) is not true then
    raise exception 'performances must be a list of 1 to 10'
      using errcode = '22023';
  end if;
  for item, item_name in
    select value, 'Performance ' || ordinality
    from jsonb_array_elements(submission -> 'performances') with ordinality
    order by ordinality
  loop
    if jsonb_typeof(item) <> 'object' then
      raise exception '% must be an object', item_name using errcode = '22023';
    end if;
    if item - array['starts_at', 'ends_at'] <> '{}' then
      raise exception '% has an unknown key', item_name using errcode = '22023';
    end if;
    foreach field in array array['starts_at', 'ends_at'] loop
      continue when field = 'ends_at' and item ->> field is null;
      -- The form alone would let 30 February through to the cast.
      if (
        jsonb_typeof(item -> field) = 'string'
        and item ->> field ~ moment_form
        and pg_input_is_valid(item ->> field, 'timestamptz')
      ) is not true then
        raise exception
          '%: % must be a moment like 2027-01-10T09:00:00.000Z',
          item_name, field using errcode = '22023';
      end if;
    end loop;
    starts_at := (item ->> 'starts_at')::timestamptz;
    ends_at := (item ->> 'ends_at')::timestamptz;

    if starts_at <= now() then
      raise exception '%: starts_at must be later than now', item_name
        using errcode = '22023';
    end if;
    if starts_at > now() + interval '1 year' then
      raise exception '%: starts_at must be at most a year ahead', item_name
        using errcode = '22023';
    end if;
    if starts_at = any (starts) then
      raise exception '%: starts_at is there twice', item_name
        using errcode = '22023';
    end if;
    if ends_at <= starts_at then
      raise exception '%: ends_at must be later than starts_at', item_name
        using errcode = '22023';
    end if;
    if (ends_at at time zone 'Europe/Sofia')::date
      <> (starts_at at time zone 'Europe/Sofia')::date
    then
      raise exception '%: ends_at must be on the same day in Sofia', item_name
        using errcode = '22023';
    end if;
    -- A rule of the table. It matters on the day in October that has 25 hours.
    if ends_at > starts_at + interval '24 hours' then
      raise exception '%: ends_at must be within 24 hours of starts_at',
        item_name using errcode = '22023';
    end if;

    starts := array_append(starts, starts_at);
    ends := array_append(ends, ends_at);
  end loop;

  -- In order of time, so that the order of sending makes no difference.
  sent_fingerprint := sha256(convert_to((
    cleaned || jsonb_build_object('performances', (
      select jsonb_agg(jsonb_build_array(p.starts_at, p.ends_at)
        order by p.starts_at)
      from unnest(starts, ends) as p (starts_at, ends_at)
    ))
  )::text || coalesce(changed_event::text, ''), 'UTF8'));

  -- Calls wait for each other from here on, so that two at once can neither
  -- store the same event twice nor pass the limit.
  perform pg_advisory_xact_lock(hashtextextended('submit_event', 0));

  -- Before the limit: a sender whose answer got lost must learn that it worked.
  if exists (
    select from public.event_submissions as s
    where s.fingerprint = sent_fingerprint
  ) then
    return 'repeated';
  end if;
  if (
    select count(*) from public.event_submissions as s
    where s.submitted_at > now() - interval '1 hour'
  ) >= 20 then
    return 'too_many';
  end if;

  -- Visitors can read `created_at` of a published event, and it stays when the
  -- sender's details are deleted. So it doesn't say when the event was sent.
  insert into public.events (
    created_at, is_published, title, category, description, venue, address, area,
    age_min, age_max, price_min, price_max, organiser, organiser_url
  ) values (
    'epoch', false, details.title, details.category, details.description, details.venue,
    details.address, details.area, details.age_min, details.age_max,
    details.price_min, details.price_max, details.organiser,
    details.organiser_url
  )
  returning id into new_id;
  insert into public.event_performances (event_id, starts_at, ends_at)
    select new_id, p.starts_at, p.ends_at
    from unnest(starts, ends) as p (starts_at, ends_at);
  insert into public.event_submissions (
    event_id, contact_email, fingerprint, changes_event
  ) values (
    new_id, cleaned ->> 'contact_email', sent_fingerprint, changed_event
  );

  return 'stored';
end
$_$;


ALTER FUNCTION "public"."store_submission"("submission" "jsonb", "changed_event" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."submission_for_review"("site_key" "text", "wanted_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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
      'is_published', e.is_published,
      'changes', (
        select to_jsonb(now_public) || jsonb_build_object(
          'is_published', changed.is_published
        )
        from public.events as changed
        cross join public.event_details(changed.id, s.submitted_at)
          as now_public
        where changed.id = s.changes_event
      )
    )
    from public.event_submissions as s
    join public.events as e on e.id = s.event_id
    -- The owner's rights apply here, so it finds unpublished events too.
    cross join public.event_details(e.id, '-infinity') as d
    where s.event_id = wanted_id
  );
end
$$;


ALTER FUNCTION "public"."submission_for_review"("site_key" "text", "wanted_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."submit_event"("submission" "jsonb") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  return public.store_submission(submission, null);
end
$$;


ALTER FUNCTION "public"."submit_event"("submission" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."take_due_alerts"("site_key" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  -- As in `take_due_emails()`.
  pauses constant interval[] :=
    array['5 minutes', '15 minutes', '1 hour', '4 hours', '12 hours'];
  alerts jsonb;
begin
  perform public.check_site_key(site_key);

  -- Collected or switched since then.
  delete from public.source_alerts as a
    using public.collection_sources as s
    where s.name = a.source
      and not (
        s.is_enabled
        and a.quiet_since = greatest(s.last_success_at, s.enabled_at)
      );

  -- After 10 days, `upcoming_event_cards` leaves the events out.
  insert into public.source_alerts (source, quiet_since, kind)
    select
      q.source,
      greatest(s.last_success_at, s.enabled_at),
      case
        when s.last_success_at < now() - interval '10 days' then 'hidden'
        else 'quiet'
      end
    from public.quiet_sources() as q
    join public.collection_sources as s on s.name = q.source
    on conflict (source, quiet_since, kind) do nothing;

  -- The second email says all that the first one would.
  delete from public.source_alerts as a
    where a.kind = 'quiet' and a.sent_at is null
      and exists (
        select from public.source_alerts as later
        where later.source = a.source and later.kind = 'hidden'
      );

  with due as materialized (
    select a.id from public.source_alerts as a
    where a.sent_at is null and a.next_attempt_at <= now()
    order by a.created_at, a.id
    limit 10
    for update skip locked
  ), taken as (
    update public.source_alerts as a
      set attempts = a.attempts + 1,
        next_attempt_at =
          now() + coalesce(pauses[a.attempts + 1], interval '24 hours')
      from due
      where a.id = due.id
      returning a.*
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'kind', t.kind,
        'attempt', t.attempts,
        'source', t.source,
        -- Null if it was never collected.
        'last_success_at',
        to_char(
          s.last_success_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'
        )
      )
      order by t.created_at, t.id
    ),
    '[]'
  )
  into alerts
  from taken as t
  join public.collection_sources as s on s.name = t.source;
  return alerts;
end
$$;


ALTER FUNCTION "public"."take_due_alerts"("site_key" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."take_due_emails"("site_key" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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
        -- The review link opens the change; the result is about the event.
        'event_id', case
          when t.kind = 'review' then t.event_id
          else coalesce(s.changes_event, t.event_id)
        end,
        'is_change', s.changes_event is not null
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


ALTER FUNCTION "public"."take_due_emails"("site_key" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."take_due_reports"("site_key" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  -- As in `take_due_emails()`.
  pauses constant interval[] :=
    array['5 minutes', '15 minutes', '1 hour', '4 hours', '12 hours'];
  reports jsonb;
begin
  perform public.check_site_key(site_key);
  with due as materialized (
    select r.id from public.event_reports as r
    where r.sent_at is null and r.next_attempt_at <= now()
    order by r.reported_at, r.id
    limit 10
    for update skip locked
  ), taken as (
    update public.event_reports as r
      set attempts = r.attempts + 1,
        next_attempt_at =
          now() + coalesce(pauses[r.attempts + 1], interval '24 hours')
      from due
      where r.id = due.id
      returning r.*
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'kind', 'report',
        'attempt', t.attempts,
        'problem', t.kind,
        'message', t.message,
        'event_id', t.event_id,
        'title', e.title,
        'organiser_url', e.organiser_url
      )
      order by t.reported_at, t.id
    ),
    '[]'
  )
  into reports
  from taken as t join public.events as e on e.id = t.event_id;
  return reports;
end
$$;


ALTER FUNCTION "public"."take_due_reports"("site_key" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."tell_blocked_sender_once_a_day"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if exists (
    select from public.event_submissions as s
    join public.event_submissions as earlier
      on lower(earlier.contact_email) = lower(s.contact_email)
      and earlier.decided_at = earlier.submitted_at
    join public.event_emails as m
      on m.event_id = earlier.event_id and m.kind = 'refused'
      and m.created_at > now() - interval '24 hours'
    -- Only the trigger above decides at the very moment of sending.
    where s.event_id = new.event_id and s.decided_at = s.submitted_at
  ) then
    return null;
  end if;
  return new;
end
$$;


ALTER FUNCTION "public"."tell_blocked_sender_once_a_day"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."title_key"("title" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  select nullif(
    regexp_replace(lower(title collate "bg-x-icu"), '[^[:alnum:]]+', '', 'g'), ''
  )
$$;


ALTER FUNCTION "public"."title_key"("title" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."unchecked_since"("checked_at" timestamp with time zone, "as_of" timestamp with time zone) RETURNS timestamp with time zone
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select case when checked_at < as_of - interval '3 days' then checked_at end
$$;


ALTER FUNCTION "public"."unchecked_since"("checked_at" timestamp with time zone, "as_of" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."upcoming_event_cards"("as_of" timestamp with time zone, "page_size" integer, "page_offset" integer, "on_weekdays" smallint[] DEFAULT NULL::smallint[], "at_times" "text"[] DEFAULT NULL::"text"[], "for_age" smallint DEFAULT NULL::smallint, "in_categories" "text"[] DEFAULT NULL::"text"[], "in_area" "text" DEFAULT NULL::"text", "price_limit" numeric DEFAULT NULL::numeric) RETURNS TABLE("event_id" "uuid", "day" "date", "title" "text", "category" "text", "area" "text", "age_min" smallint, "age_max" smallint, "price_min" numeric, "price_max" numeric, "performances" "jsonb", "is_match" boolean, "unchecked_since" timestamp with time zone)
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select
    e.id,
    p.day,
    e.title,
    e.category,
    e.area,
    e.age_min,
    e.age_max,
    e.price_min,
    e.price_max,
    -- Written in UTC by hand: a plain timestamptz follows the session's zone.
    jsonb_agg(
      jsonb_build_object(
        'starts_at',
        to_char(p.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'ends_at',
        to_char(p.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      )
      order by p.starts_at
    ),
    e.is_match,
    public.unchecked_since(e.checked_at, as_of)
  from (
    select
      events.*,
      coalesce(fits.all_details, false) as is_match
    from public.events
    cross join lateral (
      -- Null for a detail that isn't stated. `and` gives false if one detail
      -- doesn't fit, and otherwise null if one isn't stated.
      select
        (
          for_age is null
          or case
            when num_nulls(events.age_min, events.age_max) < 2 then
              for_age between coalesce(events.age_min, for_age)
                and coalesce(events.age_max, for_age)
          end
        )
        and (in_area is null or events.area = in_area)
        and (
          price_limit is null
          or case
            when price_limit = 0 then
              events.price_min = 0 and events.price_max = 0
            else events.price_min <= price_limit
          end
        ) as all_details
    ) as fits
    where fits.all_details is not false
      and events.cancelled_at is null
      and (
        events.checked_at is null
        or events.checked_at >= as_of - interval '10 days'
      )
      and (
        coalesce(cardinality(in_categories), 0) = 0
        or events.category = any (in_categories)
      )
  ) as e
  join (
    select
      event_id,
      starts_at,
      ends_at,
      (starts_at at time zone 'Europe/Sofia')::date as day,
      (starts_at at time zone 'Europe/Sofia')::time as sofia_time
    from public.event_performances
  ) as p on p.event_id = e.id
  where coalesce(p.ends_at, p.starts_at) > as_of
    -- Changes no result, as no performance is longer than 24 hours. It lets
    -- the index on the start be used.
    and p.starts_at > as_of - interval '24 hours'
    -- Before the filters could hide the preferred one: it hides this one also
    -- when it doesn't fit them itself.
    and not exists (
      select
      from public.event_performances as other_performance
      join public.events as other on other.id = other_performance.event_id
      where other_performance.starts_at = p.starts_at
        and other.id <> e.id
        and other.source is distinct from e.source
        -- Collected ones come first, because they are checked every day.
        and (other.source is null, other.created_at, other.id)
          < (e.source is null, e.created_at, e.id)
        and (
          other.checked_at is null
          or other.checked_at >= as_of - interval '10 days'
        )
        and public.title_key(other.title) = public.title_key(e.title)
        and coalesce(
          public.match_key(other.address) = public.match_key(e.address),
          public.match_key(other.venue) = public.match_key(e.venue)
        )
    )
    and (
      coalesce(cardinality(on_weekdays), 0) = 0
      or extract(isodow from p.day) = any (on_weekdays)
    )
    and (
      coalesce(cardinality(at_times), 0) = 0
      or case
        when p.sofia_time < '12:00' then 'morning'
        when p.sofia_time < '17:00' then 'afternoon'
        else 'evening'
      end = any (at_times)
    )
  group by
    e.id, p.day, e.title, e.category, e.area, e.age_min, e.age_max,
    e.price_min, e.price_max, e.is_match, e.checked_at
  -- The ID makes the order total, so that pages neither repeat nor skip cards.
  order by
    e.is_match desc, p.day, min(p.starts_at), e.title collate "bg-x-icu", e.id
  -- `greatest` ignores null: no size or a negative one gives no cards, and no
  -- offset or a negative one starts at the first card.
  limit least(greatest(page_size, 0), 100)
  offset greatest(page_offset, 0)
$$;


ALTER FUNCTION "public"."upcoming_event_cards"("as_of" timestamp with time zone, "page_size" integer, "page_offset" integer, "on_weekdays" smallint[], "at_times" "text"[], "for_age" smallint, "in_categories" "text"[], "in_area" "text", "price_limit" numeric) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."upcoming_event_ids"("as_of" timestamp with time zone) RETURNS "uuid"[]
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
declare
  -- The most that `upcoming_event_cards()` gives at a time.
  page_size constant integer := 100;
  found_ids uuid[] := '{}';
  page_ids uuid[];
begin
  -- The end is only against a list without end.
  for page in 0..499 loop
    select array_agg(c.event_id) into page_ids
      from public.upcoming_event_cards(as_of, page_size, page * page_size) as c;
    exit when page_ids is null;
    found_ids := found_ids || page_ids;
  end loop;
  return array(select distinct i from unnest(found_ids) as i order by i);
end
$$;


ALTER FUNCTION "public"."upcoming_event_ids"("as_of" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."waiting_too_long"() RETURNS TABLE("emails_waiting" integer, "events_waiting" integer, "has_site_key" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select
    (
      select count(*)::integer from public.event_emails as m
      where m.sent_at is null
        and m.created_at < now() - interval '6 hours'
        -- The others are dropped when the site next asks.
        and (m.kind <> 'review' or public.event_is_waiting(m.event_id))
    ) + (
      select count(*)::integer from public.event_reports as r
      where r.sent_at is null
        and r.reported_at < now() - interval '6 hours'
    ),
    (
      select count(*)::integer from public.event_submissions as s
      where s.submitted_at < now() - interval '6 hours'
        and public.event_is_waiting(s.event_id)
    ),
    exists (select from public.site_keys)
$$;


ALTER FUNCTION "public"."waiting_too_long"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."withdraw_waiting"("wanted_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  withdrawn uuid;
  is_done boolean := false;
begin
  -- The rows of events before those of submissions, as when deciding.
  perform from public.events as e
    join public.event_submissions as s on s.event_id = e.id
    where s.changes_event = wanted_id and s.decision is null
    for update of e;
  -- Both wait if the administrator published the event by hand and hid it again.
  for withdrawn in
    update public.event_submissions as s
      set decision = 'withdrawn', decided_at = now()
      where (s.event_id = wanted_id or s.changes_event = wanted_id)
        and s.decision is null
        and not exists (
          select from public.events as e
          where e.id = s.event_id and e.is_published
        )
      returning s.event_id
  loop
    perform public.allow_sending_again(withdrawn);
    is_done := true;
  end loop;
  return is_done;
end
$$;


ALTER FUNCTION "public"."withdraw_waiting"("wanted_id" "uuid") OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."accepted_reports" (
    "accepted_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."accepted_reports" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."blocked_senders" (
    "email" "text" NOT NULL,
    "reason" "text" NOT NULL,
    "blocked_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "blocked_senders_email_check" CHECK (("email" = "lower"("email")))
);


ALTER TABLE "public"."blocked_senders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."collection_sources" (
    "name" "text" NOT NULL,
    "last_success_at" timestamp with time zone,
    "is_enabled" boolean DEFAULT false NOT NULL,
    "enabled_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "has_permission" boolean DEFAULT false NOT NULL,
    CONSTRAINT "collection_sources_name_check" CHECK (("name" ~ '\S'::"text"))
);


ALTER TABLE "public"."collection_sources" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."daily_counts" (
    "day" "date" NOT NULL,
    "kind" "text" NOT NULL,
    "amount" integer NOT NULL,
    CONSTRAINT "daily_counts_kind_check" CHECK (("kind" = ANY (ARRAY['visit'::"text", 'view'::"text", 'click'::"text"])))
);


ALTER TABLE "public"."daily_counts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_emails" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_id" "uuid" NOT NULL,
    "kind" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "next_attempt_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "sent_at" timestamp with time zone,
    "last_problem" "text",
    CONSTRAINT "event_emails_kind_check" CHECK (("kind" = ANY (ARRAY['review'::"text", 'approved'::"text", 'refused'::"text"])))
);


ALTER TABLE "public"."event_emails" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_performances" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_id" "uuid" NOT NULL,
    "starts_at" timestamp with time zone NOT NULL,
    "ends_at" timestamp with time zone,
    CONSTRAINT "event_performances_at_most_24_hours" CHECK (("ends_at" <= ("starts_at" + '24:00:00'::interval))),
    CONSTRAINT "event_performances_ends_after_start" CHECK (("ends_at" > "starts_at")),
    CONSTRAINT "event_performances_start_is_finite" CHECK ("isfinite"("starts_at"))
);


ALTER TABLE "public"."event_performances" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_reports" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_id" "uuid" NOT NULL,
    "kind" "text" NOT NULL,
    "message" "text",
    "reported_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "next_attempt_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "sent_at" timestamp with time zone,
    "last_problem" "text",
    CONSTRAINT "event_reports_kind_check" CHECK (("kind" = ANY (ARRAY['time'::"text", 'place'::"text", 'price'::"text", 'cancelled'::"text", 'other'::"text"]))),
    CONSTRAINT "event_reports_message_check" CHECK ((("message" ~ '\S'::"text") AND ("char_length"("message") <= 500)))
);


ALTER TABLE "public"."event_reports" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_submissions" (
    "event_id" "uuid" NOT NULL,
    "contact_email" "text" NOT NULL,
    "submitted_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "fingerprint" "bytea" NOT NULL,
    "decision" "text",
    "decided_at" timestamp with time zone,
    "refusal_reason" "text",
    "changes_event" "uuid",
    CONSTRAINT "event_submissions_decision_check" CHECK (("decision" = ANY (ARRAY['approved'::"text", 'refused'::"text", 'withdrawn'::"text"])))
);


ALTER TABLE "public"."event_submissions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "category" "text" NOT NULL,
    "area" "text",
    "age_min" smallint,
    "age_max" smallint,
    "price_min" numeric(8,2),
    "price_max" numeric(8,2),
    "is_published" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "description" "text",
    "venue" "text",
    "address" "text",
    "organiser" "text",
    "organiser_url" "text",
    "source" "text",
    "source_key" "text",
    "checked_at" timestamp with time zone,
    "cancelled_at" timestamp with time zone,
    CONSTRAINT "events_address_not_blank" CHECK (("address" ~ '\S'::"text")),
    CONSTRAINT "events_age_max_not_negative" CHECK (("age_max" >= 0)),
    CONSTRAINT "events_age_min_not_negative" CHECK (("age_min" >= 0)),
    CONSTRAINT "events_age_range_ordered" CHECK (("age_min" <= "age_max")),
    CONSTRAINT "events_area_not_blank" CHECK (("area" ~ '\S'::"text")),
    CONSTRAINT "events_category_known" CHECK (("category" = ANY (ARRAY['theatre'::"text", 'workshop'::"text", 'concert'::"text", 'museum'::"text", 'festival'::"text", 'sport'::"text", 'other'::"text"]))),
    CONSTRAINT "events_description_not_blank" CHECK (("description" ~ '\S'::"text")),
    CONSTRAINT "events_organiser_not_blank" CHECK (("organiser" ~ '\S'::"text")),
    CONSTRAINT "events_organiser_url_web_address" CHECK (("organiser_url" ~ '^https?://\S+$'::"text")),
    CONSTRAINT "events_origin_complete" CHECK (("num_nulls"("source", "source_key", "checked_at") = ANY (ARRAY[0, 3]))),
    CONSTRAINT "events_price_max_needs_min" CHECK ((("price_max" IS NULL) OR ("price_min" IS NOT NULL))),
    CONSTRAINT "events_price_max_valid" CHECK ((("price_max" >= (0)::numeric) AND ("price_max" <> 'NaN'::numeric))),
    CONSTRAINT "events_price_min_valid" CHECK ((("price_min" >= (0)::numeric) AND ("price_min" <> 'NaN'::numeric))),
    CONSTRAINT "events_price_range_ordered" CHECK (("price_min" <= "price_max")),
    CONSTRAINT "events_source_key_not_blank" CHECK (("source_key" ~ '\S'::"text")),
    CONSTRAINT "events_source_not_blank" CHECK (("source" ~ '\S'::"text")),
    CONSTRAINT "events_title_not_blank" CHECK (("title" ~ '\S'::"text")),
    CONSTRAINT "events_venue_not_blank" CHECK (("venue" ~ '\S'::"text"))
);


ALTER TABLE "public"."events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."site_admins" (
    "is_only" boolean DEFAULT true NOT NULL,
    "email_hash" "bytea" NOT NULL,
    CONSTRAINT "site_admins_is_only_check" CHECK ("is_only")
);


ALTER TABLE "public"."site_admins" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."site_keys" (
    "is_only" boolean DEFAULT true NOT NULL,
    "key_hash" "bytea" NOT NULL,
    CONSTRAINT "site_keys_is_only_check" CHECK ("is_only")
);


ALTER TABLE "public"."site_keys" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."source_alerts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "source" "text" NOT NULL,
    "quiet_since" timestamp with time zone NOT NULL,
    "kind" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "next_attempt_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "sent_at" timestamp with time zone,
    "last_problem" "text",
    CONSTRAINT "source_alerts_kind_check" CHECK (("kind" = ANY (ARRAY['quiet'::"text", 'hidden'::"text"])))
);


ALTER TABLE "public"."source_alerts" OWNER TO "postgres";


ALTER TABLE ONLY "public"."blocked_senders"
    ADD CONSTRAINT "blocked_senders_pkey" PRIMARY KEY ("email");



ALTER TABLE ONLY "public"."collection_sources"
    ADD CONSTRAINT "collection_sources_pkey" PRIMARY KEY ("name");



ALTER TABLE ONLY "public"."daily_counts"
    ADD CONSTRAINT "daily_counts_pkey" PRIMARY KEY ("day", "kind");



ALTER TABLE ONLY "public"."event_emails"
    ADD CONSTRAINT "event_emails_event_id_kind_key" UNIQUE ("event_id", "kind");



ALTER TABLE ONLY "public"."event_emails"
    ADD CONSTRAINT "event_emails_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_performances"
    ADD CONSTRAINT "event_performances_one_per_start" UNIQUE ("event_id", "starts_at");



ALTER TABLE ONLY "public"."event_performances"
    ADD CONSTRAINT "event_performances_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_reports"
    ADD CONSTRAINT "event_reports_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_submissions"
    ADD CONSTRAINT "event_submissions_fingerprint_key" UNIQUE ("fingerprint");



ALTER TABLE ONLY "public"."event_submissions"
    ADD CONSTRAINT "event_submissions_pkey" PRIMARY KEY ("event_id");



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_one_per_source_key" UNIQUE ("source", "source_key");



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."site_admins"
    ADD CONSTRAINT "site_admins_pkey" PRIMARY KEY ("is_only");



ALTER TABLE ONLY "public"."site_keys"
    ADD CONSTRAINT "site_keys_pkey" PRIMARY KEY ("is_only");



ALTER TABLE ONLY "public"."source_alerts"
    ADD CONSTRAINT "source_alerts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."source_alerts"
    ADD CONSTRAINT "source_alerts_source_quiet_since_kind_key" UNIQUE ("source", "quiet_since", "kind");



CREATE INDEX "event_performances_starts_at_idx" ON "public"."event_performances" USING "btree" ("starts_at");



CREATE INDEX "event_reports_event_id_idx" ON "public"."event_reports" USING "btree" ("event_id");



CREATE INDEX "event_submissions_changes_event_idx" ON "public"."event_submissions" USING "btree" ("changes_event");



CREATE UNIQUE INDEX "event_submissions_one_change_waits" ON "public"."event_submissions" USING "btree" ("changes_event") WHERE ("decision" IS NULL);



CREATE OR REPLACE TRIGGER "add_result_email" AFTER UPDATE OF "decision" ON "public"."event_submissions" FOR EACH ROW WHEN ((("old"."decision" IS NULL) AND ("new"."decision" = ANY (ARRAY['approved'::"text", 'refused'::"text"])))) EXECUTE FUNCTION "public"."add_due_email"();



CREATE OR REPLACE TRIGGER "add_review_email" AFTER INSERT ON "public"."event_submissions" FOR EACH ROW EXECUTE FUNCTION "public"."add_due_email"();



CREATE OR REPLACE TRIGGER "allow_refused_by_block_again" AFTER DELETE ON "public"."blocked_senders" FOR EACH ROW EXECUTE FUNCTION "public"."allow_refused_by_block_again"();



CREATE OR REPLACE TRIGGER "delete_details_of_change" AFTER DELETE ON "public"."event_submissions" FOR EACH ROW WHEN (("old"."changes_event" IS NOT NULL)) EXECUTE FUNCTION "public"."delete_details_of_change"();



CREATE OR REPLACE TRIGGER "keep_change_unpublished" BEFORE UPDATE OF "is_published" ON "public"."events" FOR EACH ROW WHEN ("new"."is_published") EXECUTE FUNCTION "public"."keep_change_unpublished"();



CREATE OR REPLACE TRIGGER "note_source_switched_on" BEFORE UPDATE ON "public"."collection_sources" FOR EACH ROW WHEN (("new"."is_enabled" AND (NOT "old"."is_enabled"))) EXECUTE FUNCTION "public"."note_source_switched_on"();



CREATE OR REPLACE TRIGGER "refuse_blocked_sender" BEFORE INSERT ON "public"."event_submissions" FOR EACH ROW EXECUTE FUNCTION "public"."refuse_blocked_sender"();



CREATE OR REPLACE TRIGGER "tell_blocked_sender_once_a_day" BEFORE INSERT ON "public"."event_emails" FOR EACH ROW WHEN (("new"."kind" = 'refused'::"text")) EXECUTE FUNCTION "public"."tell_blocked_sender_once_a_day"();



ALTER TABLE ONLY "public"."event_emails"
    ADD CONSTRAINT "event_emails_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."event_submissions"("event_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_performances"
    ADD CONSTRAINT "event_performances_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_reports"
    ADD CONSTRAINT "event_reports_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_submissions"
    ADD CONSTRAINT "event_submissions_changes_event_fkey" FOREIGN KEY ("changes_event") REFERENCES "public"."events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_submissions"
    ADD CONSTRAINT "event_submissions_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."source_alerts"
    ADD CONSTRAINT "source_alerts_source_fkey" FOREIGN KEY ("source") REFERENCES "public"."collection_sources"("name") ON DELETE CASCADE;



CREATE POLICY "Performances of visible events are public" ON "public"."event_performances" FOR SELECT TO "authenticated", "anon" USING ((EXISTS ( SELECT 1
   FROM "public"."events"
  WHERE ("events"."id" = "event_performances"."event_id"))));



CREATE POLICY "Published events are public" ON "public"."events" FOR SELECT TO "authenticated", "anon" USING (("is_published" AND (("source" IS NULL) OR "public"."source_is_shown"("source"))));



ALTER TABLE "public"."accepted_reports" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."blocked_senders" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."collection_sources" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."daily_counts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_emails" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_performances" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_reports" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_submissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."site_admins" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."site_keys" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."source_alerts" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "public"."add_due_email"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."admin_block_sender"("wanted_id" "uuid", "hide_events" boolean, "reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_block_sender"("wanted_id" "uuid", "hide_events" boolean, "reason" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."admin_close_report"("report_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_close_report"("report_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."admin_event"("wanted_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_event"("wanted_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."admin_find_events"("wanted" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_find_events"("wanted" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."admin_overview"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_overview"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."admin_show_event"("wanted_id" "uuid", "is_shown" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_show_event"("wanted_id" "uuid", "is_shown" boolean) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."admin_site_use"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_site_use"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."admin_switch_source"("source" "text", "is_on" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_switch_source"("source" "text", "is_on" boolean) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."admin_unblock_sender"("blocked_email" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_unblock_sender"("blocked_email" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."allow_refused_by_block_again"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."allow_sending_again"("sent_id" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."apply_change"("change_id" "uuid", "changed_event" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."change_my_event"("wanted_id" "uuid", "submission" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."change_my_event"("wanted_id" "uuid", "submission" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."check_admin"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."check_site_key"("site_key" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."count_visits"("site_key" "text", "kinds" "text"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."count_visits"("site_key" "text", "kinds" "text"[]) TO "anon";



REVOKE ALL ON FUNCTION "public"."decide_submission"("site_key" "text", "wanted_id" "uuid", "verdict" "text", "reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."decide_submission"("site_key" "text", "wanted_id" "uuid", "verdict" "text", "reason" "text") TO "anon";



REVOKE ALL ON FUNCTION "public"."decide_submission_as_admin"("wanted_id" "uuid", "verdict" "text", "reason" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."delete_details_of_change"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."delete_my_account"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."delete_my_account"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."delete_old_accounts"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."delete_old_blocks"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."delete_old_reports"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."delete_old_submissions"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."event_details"("wanted_id" "uuid", "as_of" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."event_details"("wanted_id" "uuid", "as_of" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."event_details"("wanted_id" "uuid", "as_of" timestamp with time zone) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."event_is_over"("wanted_id" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."event_is_waiting"("wanted_id" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."event_state"("wanted_id" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."forget_deleted_account"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."health_check"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."health_check"() TO "anon";
GRANT ALL ON FUNCTION "public"."health_check"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."hide_event"("wanted_id" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."is_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."is_admin_email"("email" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."is_put_away"("wanted_id" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."keep_change_unpublished"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."last_change"("wanted_id" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."lock_own_event"("wanted_id" "uuid", "my_email" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."manage_my_event"("wanted_id" "uuid", "step" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."manage_my_event"("wanted_id" "uuid", "step" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."match_key"("written" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."match_key"("written" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."match_key"("written" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."my_event"("wanted_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."my_event"("wanted_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."my_events"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."my_events"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."note_source_switched_on"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."organiser_email"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."quiet_sources"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."quiet_sources"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."record_alert_result"("site_key" "text", "alert_id" "uuid", "was_sent" boolean, "problem" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."record_alert_result"("site_key" "text", "alert_id" "uuid", "was_sent" boolean, "problem" "text") TO "anon";



REVOKE ALL ON FUNCTION "public"."record_email_result"("site_key" "text", "email_id" "uuid", "was_sent" boolean, "problem" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."record_email_result"("site_key" "text", "email_id" "uuid", "was_sent" boolean, "problem" "text") TO "anon";



REVOKE ALL ON FUNCTION "public"."record_report_result"("site_key" "text", "report_id" "uuid", "was_sent" boolean, "problem" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."record_report_result"("site_key" "text", "report_id" "uuid", "was_sent" boolean, "problem" "text") TO "anon";



REVOKE ALL ON FUNCTION "public"."refuse_blocked_sender"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."report_event"("site_key" "text", "wanted_id" "uuid", "kind" "text", "message" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."report_event"("site_key" "text", "wanted_id" "uuid", "kind" "text", "message" "text") TO "anon";



REVOKE ALL ON FUNCTION "public"."set_site_admin"("email_hash" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."set_site_key"("key_hash" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."source_is_enabled"("source" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."source_is_enabled"("source" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."source_is_shown"("source" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."source_is_shown"("source" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."source_is_shown"("source" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."store_collection"("collected_source" "text", "from_day" "date", "until_day" "date", "collected_events" "jsonb", "accept_fewer" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."store_collection"("collected_source" "text", "from_day" "date", "until_day" "date", "collected_events" "jsonb", "accept_fewer" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."store_submission"("submission" "jsonb", "changed_event" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."submission_for_review"("site_key" "text", "wanted_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."submission_for_review"("site_key" "text", "wanted_id" "uuid") TO "anon";



REVOKE ALL ON FUNCTION "public"."submit_event"("submission" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."submit_event"("submission" "jsonb") TO "anon";



REVOKE ALL ON FUNCTION "public"."take_due_alerts"("site_key" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."take_due_alerts"("site_key" "text") TO "anon";



REVOKE ALL ON FUNCTION "public"."take_due_emails"("site_key" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."take_due_emails"("site_key" "text") TO "anon";



REVOKE ALL ON FUNCTION "public"."take_due_reports"("site_key" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."take_due_reports"("site_key" "text") TO "anon";



REVOKE ALL ON FUNCTION "public"."tell_blocked_sender_once_a_day"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."title_key"("title" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."title_key"("title" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."title_key"("title" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."unchecked_since"("checked_at" timestamp with time zone, "as_of" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."unchecked_since"("checked_at" timestamp with time zone, "as_of" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."unchecked_since"("checked_at" timestamp with time zone, "as_of" timestamp with time zone) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."upcoming_event_cards"("as_of" timestamp with time zone, "page_size" integer, "page_offset" integer, "on_weekdays" smallint[], "at_times" "text"[], "for_age" smallint, "in_categories" "text"[], "in_area" "text", "price_limit" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."upcoming_event_cards"("as_of" timestamp with time zone, "page_size" integer, "page_offset" integer, "on_weekdays" smallint[], "at_times" "text"[], "for_age" smallint, "in_categories" "text"[], "in_area" "text", "price_limit" numeric) TO "anon";
GRANT ALL ON FUNCTION "public"."upcoming_event_cards"("as_of" timestamp with time zone, "page_size" integer, "page_offset" integer, "on_weekdays" smallint[], "at_times" "text"[], "for_age" smallint, "in_categories" "text"[], "in_area" "text", "price_limit" numeric) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."upcoming_event_ids"("as_of" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."upcoming_event_ids"("as_of" timestamp with time zone) TO "anon";



REVOKE ALL ON FUNCTION "public"."waiting_too_long"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."waiting_too_long"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."withdraw_waiting"("wanted_id" "uuid") FROM PUBLIC;



GRANT SELECT ON TABLE "public"."event_performances" TO "anon";
GRANT SELECT ON TABLE "public"."event_performances" TO "authenticated";



GRANT SELECT ON TABLE "public"."events" TO "anon";
GRANT SELECT ON TABLE "public"."events" TO "authenticated";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT UPDATE ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT UPDATE ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT UPDATE ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO "service_role";
