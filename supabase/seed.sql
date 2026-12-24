-- Made-up events: none of them is real. Only for local development; no
-- deployment loads them. `npm run db:reset` and the first `db:start` do. To renew
-- the dates and keep your other data: npx supabase db query -f supabase/seed.sql
-- That command takes one statement, so everything is in one block.
do $samples$
declare
  today date := (now() at time zone 'Europe/Sofia')::date;
  -- The working days and the weekend days of the six weeks from tomorrow:
  -- always 30 and 12, whichever day this runs.
  working date[];
  weekend date[];
begin
  -- The SHA-256 of the made-up SITE_KEY in .env.example.
  perform public.set_site_key('3c11e048fc2e3aa28f55e98e7770419b35313a2bf8fe5c6f9fea8f6973feaec5');

  -- The SHA-256 of ADMIN_EMAIL in .env.example.
  perform public.set_site_admin('a5f52d14c3fc8186621560096e5d59e6244a40efd78c497223a37d64a98103e3');

  select
    array_agg(today + n order by n)
      filter (where extract(isodow from today + n) < 6),
    array_agg(today + n order by n)
      filter (where extract(isodow from today + n) >= 6)
  into working, weekend
  from generate_series(1, 42) as n;

  -- Nothing is collected here, so nobody should be reminded of it.
  update public.collection_sources set is_enabled = false
    where name = 'sofia-puppet-theatre';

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
      (4, 'Работилница за хартиени дракони', 'workshop', 'Студентски',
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
        4, 8, 8, 8, '{12:00}', 60, '{1}', '{1}', false),
      (23, 'Лисицата, която забрави часа', 'theatre', 'Оборище',
        4, 9, 9, 9, '{11:00}', 50, '{5}', '{3}', true),
      -- The first one again, as if a visitor had sent it too. The list shows
      -- only the first.
      (24, 'ТАРАЛЕЖЪТ, който търсеше есента', 'theatre', null,
        3, null, 10, 10, '{11:00}', null, '{}', '{1}', true)
  ),
  -- Where and by whom, all invented. A sample left out here has none of it.
  details (
    number, description, venue, address, organiser, organiser_url
  ) as (
    values
      (1, E'Таралежът Бодлю тръгва да търси есента, а намира само листа, гъби и един много сънлив охлюв.\nПомогнете му да не подмине тиквата!',
        'Куклен театър „Шареният таралеж“', 'ул. „Примерна“ 1',
        'Трупа „Бодливите приятели“', 'https://example.org/taralezh'),
      (2, 'Едно малко облаче не иска да вали, без да си има чадър. Ще му намерим ли подходящия?',
        'Сцена „Под дъгата“', 'ул. „Измислена“ 5',
        'Трупа „Капчици“', 'https://example.org/oblache'),
      (3, 'Всички леви чорапи изчезнаха! Кралицата на прането събира смелчаци, които да надникнат зад пералнята.',
        'Куклен театър „Шареният таралеж“', 'ул. „Примерна“ 1',
        'Трупа „Бодливите приятели“', 'https://example.org/chorapi'),
      (4, E'Сгъваме, лепим и боядисваме, докато драконът разпери криле.\nВсеки си тръгва със своя (и той не яде домашни).',
        'Ателие „Смешната ножица“', 'ул. „Въображаема“ 12',
        'Клуб „Хартиен рев“', 'https://example.org/drakoni'),
      (5, 'Три очи, пет крака или нос на върха на главата: тук всяко чудовище е красиво. Носете дрехи, които обичат глина.',
        'Ателие „Кална лапичка“', 'ул. „Измислена“ 8',
        'Студио „Веселата буца“', 'https://example.org/chudovishta'),
      (6, 'Сода, оцет и много „Ооо!“. Малките учени сами ще разберат защо вулканът кипи.',
        'Работилница „Бурканче“', 'ул. „Примерна“ 22',
        'Клуб „Любопитната молекула“', 'https://example.org/vulkan'),
      (7, 'Боички по пръстите, по листа и малко по носа. Престилките са от нас.',
        'Ателие „Петно“', null,
        'Студио „Веселата буца“', 'https://example.org/boichki'),
      (8, 'Бухалът пее ниско, синигерът високо, а публиката може да пляска, да пълзи и да подремва.',
        'Зала „Жълъдче“', 'ул. „Въображаема“ 3',
        'Ансамбъл „Горски гласчета“', 'https://example.org/gora'),
      (10, E'Охлювът Охльо не бърза за никъде, но пее най-смело от всички.\nПрипевите се учат на място.',
        'Зала „Жълъдче“', 'ул. „Въображаема“ 3',
        'Ансамбъл „Горски гласчета“', 'https://example.org/ohlyuv'),
      (11, 'С карта в ръка търсим скрити знаци между камъните. Внимание: гущерите знаят отговорите, но не подсказват.',
        'Музей на изгубените копчета', 'ул. „Измислена“ 40',
        'Клуб „Малките откриватели“', 'https://example.org/sakrovishta'),
      (12, 'Топим перото, пишем тайно послание и се опитваме да не направим мастилено езеро.',
        'Къща на старите мастилници', 'ул. „Примерна“ 7',
        'Клуб „Малките откриватели“', 'https://example.org/pero'),
      (13, 'Един часовник в музея упорито върви наобратно. Ще разберем ли защо, преди да е станало вчера?',
        'Музей на изгубените копчета', 'ул. „Измислена“ 40',
        null, null),
      (14, 'Хвърчила на точки, на райета и с дълги опашки. Донесете своето или си направете едно на поляната.',
        'Поляната на шарените опашки', null,
        'Сдружение „Попътен вятър“', 'https://example.org/hvarchila'),
      (16, E'Големи мехури, малки мехури и мехур, в който се побира цял човек.\nПуканията са безплатни.',
        'Полянката „Пук“', null,
        'Сдружение „Смешните ботуши“', 'https://example.org/mehuri'),
      (17, 'Скачаме, квакаме и предаваме нататък зеленото листо. Печелят всички, които са се смели.',
        'Площадка „Жабешки скок“', 'ул. „Въображаема“ 15',
        'Сдружение „Смешните ботуши“', 'https://example.org/zhabi'),
      (18, 'Протягаме се като мечета след зимен сън и дишаме като доволни пчелари.',
        'Студио „Меча лапа“', 'ул. „Примерна“ 9',
        'Студио „Меча лапа“', 'https://example.org/mecheta'),
      (20, 'С лупа в ръка надничаме под листата. Буболечките се гледат, но не се отнасят вкъщи.',
        'Градинка „Шестте крачета“', 'ул. „Измислена“ 2',
        'Клуб „Малките откриватели“', 'https://example.org/bubolechki'),
      (21, E'Броим звезди, търсим съзвездия и си измисляме свои.\nВземете топла жилетка и едно желание.',
        'Покривът на къщата „Комета“', 'ул. „Въображаема“ 30',
        'Клуб „Любопитната молекула“', 'https://example.org/zvezdi'),
      (22, 'Куклите още си учат репликите и малко се притесняват.',
        'Куклен театър „Шареният таралеж“', 'ул. „Примерна“ 1',
        'Трупа „Бодливите приятели“', 'https://example.org/repetitsia'),
      (24, 'Ходихме миналата година и много се смяхме.',
        'Шареният таралеж', 'гр. София, ул. Примерна 1', null, null)
  ),
  -- As if collected from made-up sources: one works, one is quiet, so its event
  -- is marked, and one was quiet for so long that its event left the list.
  checks (number, source, days_ago) as (
    values
      (1, 'sample-source', 0),
      (2, 'sample-quiet-source', 4),
      (23, 'sample-lost-source', 11)
  ),
  collected as (
    insert into public.collection_sources (
      name, is_enabled, has_permission, enabled_at, last_success_at
    )
      select source, true, true, moment, moment
      from checks
      cross join lateral (
        select now() - make_interval(days => days_ago) as moment
      ) as c
      on conflict (name) do update set
        is_enabled = true,
        has_permission = true,
        enabled_at = excluded.enabled_at,
        last_success_at = excluded.last_success_at
  ),
  identified as (
    select
      ('5eed0000-0000-4000-8000-' || lpad(number::text, 12, '0'))::uuid as id,
      *
    from samples
    left join details using (number)
    left join checks using (number)
  ),
  added as (
    insert into public.events (
      id, title, category, area, age_min, age_max, price_min, price_max,
      description, venue, address, organiser, organiser_url, is_published,
      source, source_key, checked_at
    )
    select
      id, title, category, area, age_min, age_max, price_min, price_max,
      description, venue, address, organiser, organiser_url, is_published,
      source,
      case when source is not null then number::text end,
      now() - make_interval(days => days_ago)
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
