import { afterAll, beforeAll, expect, test } from "vitest";
import { runSql, selectSql } from "./database";

// Fixed IDs, so that leftovers of an interrupted run are removed too.
const id = (n: number) =>
  `00000000-0000-4000-8000-0000000002${String(n).padStart(2, "0")}`;

const accepted = id(1);
const another = id(2);
// Each refused event has its own ID, so that one wrongly stored can't make
// another fail for the wrong reason.
let lastRefused = 2;

// Also removes a record that a missing rule let in.
const removeTestEvents = `delete from public.events
  where id::text like '${id(0).slice(0, -2)}%'`;

beforeAll(async () => {
  await runSql(
    removeTestEvents,
    `insert into public.events (id, title, category) values
      ('${accepted}', 'Test accepted', 'theatre'),
      ('${another}', 'Test another', 'other')`,
    `insert into public.event_performances (event_id, starts_at) values
      ('${accepted}', '2091-01-01 11:00+02')`,
  );
});

afterAll(async () => {
  await runSql(removeTestEvents);
});

const valid = { title: "'Test refused'", category: "'other'" };

// Where a collected event comes from.
const origin: Record<string, string> = {
  source: "'test-rules'",
  source_key: "'1/hall'",
  checked_at: "'2091-01-01 03:17Z'",
};

test.concurrent.each<[string, Record<string, string>, string]>([
  ["an empty title", { title: "''" }, "events_title_not_blank"],
  ["a title of spaces", { title: "'   '" }, "events_title_not_blank"],
  [
    "a title of tabs and line breaks",
    { title: "E'\\t\\r\\n'" },
    "events_title_not_blank",
  ],
  ["an unknown category", { category: "'circus'" }, "events_category_known"],
  ["an empty area", { area: "''" }, "events_area_not_blank"],
  ["a blank area", { area: "E' \\t\\r\\n'" }, "events_area_not_blank"],
  ["a negative youngest age", { age_min: "-1" }, "events_age_min_not_negative"],
  ["a negative oldest age", { age_max: "-1" }, "events_age_max_not_negative"],
  [
    "a youngest age above the oldest",
    { age_min: "8", age_max: "7" },
    "events_age_range_ordered",
  ],
  ["a negative lowest price", { price_min: "-0.01" }, "events_price_min_valid"],
  [
    "a negative highest price",
    { price_min: "0", price_max: "-0.01" },
    // It is also below the lowest; Postgres reports the first name in order.
    "events_price_max_valid",
  ],
  [
    "a lowest price that is no number",
    { price_min: "'NaN'" },
    "events_price_min_valid",
  ],
  [
    "a highest price that is no number",
    { price_min: "5", price_max: "'NaN'" },
    "events_price_max_valid",
  ],
  [
    "a lowest price above the highest",
    { price_min: "10", price_max: "9.99" },
    "events_price_range_ordered",
  ],
  [
    "a highest price without a lowest",
    { price_max: "10" },
    "events_price_max_needs_min",
  ],
  ...["description", "venue", "address", "organiser"].flatMap(
    (column): [string, Record<string, string>, string][] => [
      [`an empty ${column}`, { [column]: "''" }, `events_${column}_not_blank`],
      [
        `a blank ${column}`,
        { [column]: "E' \\t\\r\\n'" },
        `events_${column}_not_blank`,
      ],
    ],
  ),
  ...[
    ["that runs a script", "javascript:alert(1)"],
    ["without http or https", "www.example.org"],
    ["that is empty", ""],
    ["with a space in it", "https://example.org/a page"],
  ].map(([what, url]): [string, Record<string, string>, string] => [
    `an organiser's link ${what}`,
    { organiser_url: `'${url}'` },
    "events_organiser_url_web_address",
  ]),
  ...[
    ["only a source", "source"],
    ["only an identity at the source", "source_key"],
    ["only a time of checking", "checked_at"],
    ["no time of checking", "source, source_key"],
    ["no identity at its source", "source, checked_at"],
    ["no source for its identity", "source_key, checked_at"],
  ].map(([what, columns]): [string, Record<string, string>, string] => [
    `an event with ${what}`,
    Object.fromEntries(
      columns.split(", ").map((column) => [column, origin[column]]),
    ),
    "events_origin_complete",
  ]),
  ["an empty source", { ...origin, source: "''" }, "events_source_not_blank"],
  [
    "a blank identity at the source",
    { ...origin, source_key: "E' \\t\\r\\n'" },
    "events_source_key_not_blank",
  ],
])("refuses %s", async (_case, values, constraint) => {
  const row = { id: `'${id(++lastRefused)}'`, ...valid, ...values };

  await expect(
    runSql(`insert into public.events (${Object.keys(row).join(", ")})
      values (${Object.values(row).join(", ")})`),
  ).rejects.toThrow(`violates check constraint "${constraint}"`);
});

test.concurrent.each([
  [
    "that ends at its start",
    "2091-02-01 11:00+02",
    "event_performances_ends_after_start",
  ],
  [
    "that ends before its start",
    "2091-02-01 10:59+02",
    "event_performances_ends_after_start",
  ],
  [
    "that lasts more than 24 hours",
    "2091-02-02 11:00:01+02",
    "event_performances_at_most_24_hours",
  ],
])("refuses a performance %s", async (_case, endsAt, constraint) => {
  await expect(
    runSql(`insert into public.event_performances
      (event_id, starts_at, ends_at)
      values ('${accepted}', '2091-02-01 11:00+02', '${endsAt}')`),
  ).rejects.toThrow(`violates check constraint "${constraint}"`);
});

test.concurrent.each(["infinity", "-infinity"])(
  "refuses a performance that starts at %s",
  async (start) => {
    await expect(
      runSql(`insert into public.event_performances (event_id, starts_at)
        values ('${accepted}', '${start}')`),
    ).rejects.toThrow(
      'violates check constraint "event_performances_start_is_finite"',
    );
  },
);

test("refuses a second performance for the same event and start", async () => {
  // The same moment, written with another offset.
  await expect(
    runSql(`insert into public.event_performances (event_id, starts_at)
      values ('${accepted}', '2091-01-01 09:00Z')`),
  ).rejects.toThrow(
    'violates unique constraint "event_performances_one_per_start"',
  );
});

test.concurrent.each(["http://example.org", "https://example.org/a?b=1#c"])(
  "accepts the organiser's link %s",
  async (url) => {
    const row = {
      id: `'${id(++lastRefused)}'`,
      ...valid,
      organiser_url: `'${url}'`,
    };

    await expect(
      runSql(`insert into public.events (${Object.keys(row).join(", ")})
        values (${Object.values(row).join(", ")})`),
    ).resolves.toBeUndefined();
  },
);

test("accepts values at the edge of the rules", async () => {
  await runSql(
    `update public.events
      set age_min = 0, age_max = 0, price_min = 0, price_max = 0, area = 'a'
      where id = '${accepted}'`,
    // A lowest price alone means "from".
    `update public.events set age_max = 3, price_min = 5
      where id = '${another}'`,
    // Exactly 24 hours, and the start that the other event already has.
    `insert into public.event_performances (event_id, starts_at, ends_at)
      values
      ('${accepted}', '2091-03-01 11:00+02', '2091-03-02 11:00+02'),
      ('${another}', '2091-01-01 11:00+02', null)`,
  );

  const [counts] = await selectSql(`
    select count(*)::int as performances from public.event_performances
    where event_id in ('${accepted}', '${another}')
  `);

  expect(counts).toEqual({ performances: 3 });
});

test("accepts an event with its source, and refuses it a second time", async () => {
  const add = (values: Record<string, string>) => {
    const row = { id: `'${id(++lastRefused)}'`, ...valid, ...values };
    return runSql(`insert into public.events (${Object.keys(row).join(", ")})
      values (${Object.values(row).join(", ")})`);
  };

  await add(origin);
  // The same identity at another source, and another one at the same source.
  await add({ ...origin, source: "'test-rules-2'" });
  await add({ ...origin, source_key: "'1/other-hall'" });

  await expect(add(origin)).rejects.toThrow(
    'violates unique constraint "events_one_per_source_key"',
  );
  expect(
    await selectSql(`
      select source, source_key,
        checked_at = '2091-01-01 03:17Z' as has_time_of_check
      from public.events where source like 'test-rules%'
      order by source, source_key
    `),
  ).toEqual([
    { source: "test-rules", source_key: "1/hall", has_time_of_check: true },
    {
      source: "test-rules",
      source_key: "1/other-hall",
      has_time_of_check: true,
    },
    { source: "test-rules-2", source_key: "1/hall", has_time_of_check: true },
  ]);
});

test("accepts events typed in by hand, without a source", async () => {
  const rows = await selectSql(`
    select source, source_key, checked_at from public.events
    where id in ('${accepted}', '${another}')
  `);

  const none = { source: null, source_key: null, checked_at: null };
  expect(rows).toEqual([none, none]);
});
