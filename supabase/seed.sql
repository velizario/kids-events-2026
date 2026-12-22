-- Made-up events for the local database only: none of them is real.
-- `npm run db:reset` and the first `db:start` load them. To renew the dates and
-- keep your other data: npx supabase db query -f supabase/seed.sql
-- That command takes one statement, so everything is in one block.
do $samples$
declare
  today date := (now() at time zone 'Europe/Sofia')::date;
  -- The working days and the weekend days of the six weeks from tomorrow:
  -- always 30 and 12, whichever day this runs.
  working date[];
  weekend date[];
begin
  select
    array_agg(today + n order by n)
      filter (where extract(isodow from today + n) < 6),
    array_agg(today + n order by n)
      filter (where extract(isodow from today + n) >= 6)
  into working, weekend
  from generate_series(1, 42) as n;

  -- Sample IDs all start like this. Performances go with their events.
  delete from public.events where id::text like '5eed0000-0000-4000-8000-%';

  -- `on_working` and `on_weekend` are positions in the two lists of days.
  -- `times` are Sofia times; `minutes` is null when the end isn't known.
  with samples (
    number, title, category, area, age_min, age_max, price_min, price_max,
    times, minutes, on_working, on_weekend, is_published
  ) as (
    values
      (1, 'Таралежът, който търсеше есента', 'theatre', 'Оборище',
        3, 7, 10, 10, '{11:00,16:00}'::time[], 50,
        '{2,12}'::int[], '{1,5,9}'::int[], true),
      (2, 'Облачето с чадъра', 'theatre', 'Лозенец',
        2, 6, 8, 8, '{10:30}', 45, '{7}', '{2,6,10}', true),
      (3, 'Кралството на изгубените чорапи', 'theatre', 'Младост',
        5, 12, 8, 12, '{17:30}', 70, '{4,14,24}', '{3}', true),
      (4, 'Работилница за хартиени дракони', 'workshop', 'Студентски град',
        6, 10, 15, null, '{11:00}', 90, '{}', '{1,4,8,11}', true),
      (5, 'Глинени чудовища за начинаещи', 'workshop', 'Люлин',
        5, 12, 12, 12, '{17:30}', 90, '{3,8,13,18,23,28}', '{}', true),
      (6, 'Малки учени: вулкан в буркан', 'workshop', 'Изгрев',
        7, null, 14, 18, '{10:30,14:00}', 60, '{}', '{2,7}', true),
      (7, 'Рисуваме с пръсти и боички', 'workshop', null,
        null, 3, 6, null, '{10:00}', null, '{5,15,25}', '{}', true),
      (8, 'Концерт за най-малките: гората пее', 'concert', 'Триадица',
        0, 4, 7, 7, '{10:00,11:30}', 40, '{}', '{3,6,12}', true),
      (9, 'Оркестър от тенджери и лъжици', 'concert', 'Надежда',
        null, null, 0, 0, '{18:00}', 60, '{10}', '{9}', true),
      (10, 'Песни за смелия охлюв', 'concert', 'Слатина',
        4, 10, 5, null, '{17:00}', null, '{19,29}', '{}', true),
      (11, 'Лов на съкровища сред древни камъни', 'museum', 'Витоша',
        6, 12, 4, 4, '{10:00}', 120, '{9}', '{4,10}', true),
      (12, 'Как се пише с паче перо', 'museum', 'Сердика',
        7, 12, 0, 0, '{14:00}', 60, '{1,11,21}', '{}', true),
      (13, 'Часовникът, който върви назад', 'museum', 'Красно село',
        5, null, null, null, '{11:00}', null, '{16}', '{5,11}', true),
      (14, 'Фестивал на шарените хвърчила', 'festival', 'Овча купел',
        null, null, 0, 0, '{11:00}', 420, '{}', '{5,6}', true),
      (15, 'Панаир на смешните шапки', 'festival', 'Банкя',
        null, null, 3, null, '{10:00}', 480, '{}', '{7,8}', true),
      (16, 'Дни на сапунените мехури', 'festival', 'Подуяне',
        0, 12, 0, 0, '{16:00}', 180, '{26,27,30}', '{}', true),
      (17, 'Щафета на веселите жаби', 'sport', 'Младост',
        6, 12, 0, 0, '{10:00}', 120, '{}', '{1,6,12}', true),
      (18, 'Йога за малки мечета', 'sport', 'Лозенец',
        3, 6, 9, 9, '{17:45}', 45, '{2,6,12,17,22}', '{}', true),
      (19, 'Семеен крос с балони', 'sport', null,
        null, 12, 5, 10, '{09:30}', null, '{}', '{2,8}', true),
      (20, 'С лупа по следите на буболечките', 'other', 'Изгрев',
        4, 9, 6, 6, '{10:00}', 90, '{}', '{3,7,11}', true),
      (21, 'Клуб на младите звездобройци', 'other', 'Люлин',
        8, 12, 7, 10, '{19:00}', 60, '{20}', '{4}', true),
      (22, 'Непубликувана репетиция на куклите', 'theatre', 'Оборище',
        4, 8, 8, 8, '{12:00}', 60, '{1}', '{1}', false)
  ),
  identified as (
    select
      ('5eed0000-0000-4000-8000-' || lpad(number::text, 12, '0'))::uuid as id,
      samples.*
    from samples
  ),
  added as (
    insert into public.events (
      id, title, category, area, age_min, age_max, price_min, price_max,
      is_published
    )
    select
      id, title, category, area, age_min, age_max, price_min, price_max,
      is_published
    from identified
  )
  insert into public.event_performances (event_id, starts_at, ends_at)
  select
    s.id,
    (d.day + t.time) at time zone 'Europe/Sofia',
    (d.day + t.time) at time zone 'Europe/Sofia'
      + make_interval(mins => s.minutes)
  from identified as s
  cross join lateral (
    select working[position] as day from unnest(s.on_working) as position
    union all
    select weekend[position] from unnest(s.on_weekend) as position
  ) as d
  cross join unnest(s.times) as t (time);
end
$samples$;
