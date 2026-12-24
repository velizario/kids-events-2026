import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { jobClient, runSql, selectSql, visitorClient } from "./database";

// Every test has its own source, so that none sees the events of another. The
// dates are far off, because the function treats started performances
// differently. All names are made up.
let lastSource = 0;
const newSource = () => `test-store-${++lastSource}`;

// Also removes leftovers of an interrupted run.
const removeTestEvents = [
  "delete from public.events where source like 'test-store-%'",
  "delete from public.collection_sources where name like 'test-store-%'",
];

let job: SupabaseClient;

beforeAll(async () => {
  await runSql(
    ...removeTestEvents,
    // More than there are tests. Each takes the next one.
    `insert into public.collection_sources (name, is_enabled)
      select 'test-store-' || n, true from generate_series(1, 200) as n`,
  );
  job = await jobClient();
});

afterAll(async () => {
  await runSql(...removeTestEvents);
});

const show = {
  key: "1/hall",
  title: "Test show",
  category: "theatre",
  area: null as string | null,
  age_min: 4 as number | null,
  description: "A test description" as string | null,
  venue: "Test hall",
  address: "ul. Testova 1",
  organiser: "Test theatre",
  organiser_url: "https://example.org/show___1",
  performances: ["2099-01-10T11:00", "2099-01-11T11:00"],
};

const collect = (source: string, events: unknown, options: object = {}) =>
  job.rpc("store_collection", {
    collected_source: source,
    from_day: "2099-01-01",
    until_day: "2099-04-01",
    collected_events: events,
    ...options,
  });

const storedEvents = (source: string) =>
  selectSql(`
    select e.*, coalesce((
      select json_agg(to_char(p.starts_at at time zone 'UTC',
        'YYYY-MM-DD"T"HH24:MI"Z"') order by p.starts_at)
      from public.event_performances p where p.event_id = e.id
    ), '[]') as performances
    from public.events e where e.source = '${source}' order by e.source_key
  `);

describe("adding and updating", () => {
  test("a new event is published with what the source states", async () => {
    const source = newSource();

    const { data, error } = await collect(source, [show]);

    expect(error).toBeNull();
    expect(data).toMatchObject({
      events_added: 1,
      events_changed: 0,
      performances_added: 2,
    });
    const { key, ...stated } = show;
    expect(await storedEvents(source)).toEqual([
      {
        ...stated,
        id: expect.any(String),
        source,
        source_key: key,
        checked_at: expect.any(String),
        cancelled_at: null,
        created_at: expect.any(String),
        is_published: true,
        age_max: null,
        price_min: null,
        price_max: null,
        performances: ["2099-01-10T09:00Z", "2099-01-11T09:00Z"],
      },
    ]);
  });

  test("details that the source doesn't state stay empty", async () => {
    const source = newSource();
    const bare = { ...show, age_min: null, description: null };

    const { error } = await collect(source, [bare]);

    expect(error).toBeNull();
    expect(await storedEvents(source)).toMatchObject([
      { area: null, age_min: null, description: null },
    ]);
  });

  test("a second collection changes only the time of the check", async () => {
    const source = newSource();
    await collect(source, [show]);
    await runSql(`update public.events set checked_at = '2026-01-01 00:00Z'
      where source = '${source}'`);
    const [first] = await storedEvents(source);

    const { data, error } = await collect(source, [show]);

    expect(error).toBeNull();
    expect(data).toMatchObject({
      events_added: 0,
      events_changed: 0,
      performances_added: 0,
    });
    const second = await storedEvents(source);
    expect(second).toEqual([{ ...first, checked_at: expect.any(String) }]);
    expect(second[0].checked_at).not.toBe(first.checked_at);
  });

  test("a performance given twice is stored once", async () => {
    const source = newSource();
    const twice = ["2099-01-10T11:00", "2099-01-10T11:00"];

    const { data } = await collect(source, [{ ...show, performances: twice }]);

    expect(data).toMatchObject({ performances_added: 1 });
  });

  test("a collection waits for another one of the same source", async () => {
    const source = newSource();
    // Stays open for a while after storing, as a slow run would.
    const slow = runSql(
      `perform public.store_collection('${source}', '2099-01-01', '2099-04-01',
        '${JSON.stringify([show])}')`,
      "perform pg_sleep(4)",
    );
    const isAsleep = `select 1 from pg_stat_activity
      where wait_event = 'PgSleep' and query like '%${source}''%'`;
    await expect
      .poll(() => selectSql(isAsleep), { timeout: 10_000 })
      .toHaveLength(1);

    const { data, error } = await collect(source, [show]);

    await slow;
    expect(error).toBeNull();
    expect(data).toMatchObject({ events_added: 0, performances_added: 0 });
  });

  test("changed details replace the old ones at the same address", async () => {
    const source = newSource();
    const other = { ...show, key: "2/hall" };
    await collect(source, [show, other]);
    // The administrator's own additions, which no collection states.
    await runSql(`update public.events
      set age_max = 9, price_min = 5, price_max = 8
      where source = '${source}'`);
    const [before, otherBefore] = await storedEvents(source);
    const changes = {
      title: "Test show, renamed",
      category: "workshop",
      area: "Test area",
      age_min: null,
      description: null,
      venue: "Another hall",
      address: "ul. Testova 2",
      organiser: "Another theatre",
      organiser_url: "https://example.org/renamed___1",
    };

    const { data, error } = await collect(source, [
      { ...show, ...changes },
      other,
    ]);

    expect(error).toBeNull();
    expect(data).toMatchObject({ events_added: 0, events_changed: 1 });
    const checked_at = expect.any(String);
    expect(await storedEvents(source)).toEqual([
      { ...before, ...changes, checked_at },
      { ...otherBefore, checked_at },
    ]);
  });

  test("a show in two halls is two events", async () => {
    const source = newSource();
    const elsewhere = {
      ...show,
      key: "1/other-hall",
      venue: "Other hall",
      performances: ["2099-01-10T11:00"],
    };

    await collect(source, [show, elsewhere]);

    const events = await storedEvents(source);
    expect(events).toMatchObject([
      {
        venue: "Test hall",
        performances: ["2099-01-10T09:00Z", "2099-01-11T09:00Z"],
      },
      { venue: "Other hall", performances: ["2099-01-10T09:00Z"] },
    ]);
    expect(events[0].id).not.toBe(events[1].id);
  });

  test("an event that the administrator hid stays hidden", async () => {
    const source = newSource();
    await collect(source, [show]);
    await runSql(`update public.events set is_published = false
      where source = '${source}'`);

    const { data } = await collect(source, [{ ...show, title: "Test new" }]);

    expect(data).toMatchObject({ events_added: 0, events_changed: 1 });
    expect(await storedEvents(source)).toMatchObject([
      { title: "Test new", is_published: false },
    ]);
  });

  test("times are Sofia times, before and after the clocks change", async () => {
    const source = newSource();
    // Summer time starts on Sunday, 29 March 2099.
    const performances = ["2099-03-28T11:00", "2099-03-29T11:00"];

    await collect(source, [{ ...show, performances }]);

    expect(await storedEvents(source)).toMatchObject([
      { performances: ["2099-03-28T09:00Z", "2099-03-29T08:00Z"] },
    ]);
  });

  test("the period follows Sofia days, with the first and without the last", async () => {
    const source = newSource();
    const edges = ["2099-01-01T00:00", "2099-03-31T23:59"];

    const { error } = await collect(source, [{ ...show, performances: edges }]);

    expect(error).toBeNull();
    expect(await storedEvents(source)).toMatchObject([
      { performances: ["2098-12-31T22:00Z", "2099-03-31T20:59Z"] },
    ]);
  });
});

describe("performances that have started", () => {
  const past = { from_day: "2020-01-01" };

  test("are not added", async () => {
    const source = newSource();
    const performances = ["2020-01-10T11:00", "2099-01-10T11:00"];

    const { data, error } = await collect(
      source,
      [{ ...show, performances }],
      past,
    );

    expect(error).toBeNull();
    expect(data).toMatchObject({ performances_added: 1 });
    expect(await storedEvents(source)).toMatchObject([
      { performances: ["2099-01-10T09:00Z"] },
    ]);
  });

  test("don't make a new event on their own", async () => {
    const source = newSource();
    const over = { ...show, performances: ["2020-01-10T11:00"] };

    const { data, error } = await collect(source, [over], past);

    expect(error).toBeNull();
    expect(data).toMatchObject({ events_added: 0, performances_added: 0 });
    expect(await storedEvents(source)).toEqual([]);
  });

  test("still bring new details to an event that is stored", async () => {
    const source = newSource();
    await collect(source, [show]);
    await runSql(`update public.events set checked_at = '2026-01-01 00:00Z'
      where source = '${source}'`);
    const [before] = await storedEvents(source);
    const over = {
      ...show,
      title: "Test new",
      performances: ["2020-01-10T11:00"],
    };

    const { data, error } = await collect(source, [over], {
      from_day: "2020-01-01",
      until_day: "2020-02-01",
    });

    expect(error).toBeNull();
    expect(data).toMatchObject({ events_changed: 1, performances_added: 0 });
    const [after] = await storedEvents(source);
    expect(after).toEqual({
      ...before,
      title: "Test new",
      checked_at: expect.any(String),
    });
    expect(after.checked_at).not.toBe(before.checked_at);
  });
});

describe("refusing", () => {
  const without = (field: string) => ({ ...show, [field]: undefined });
  const at = (...performances: unknown[]) => ({ ...show, performances });

  test.each<[string, unknown, string]>([
    ...[
      "key",
      "title",
      "category",
      "venue",
      "address",
      "organiser",
      "organiser_url",
    ].flatMap((field): [string, unknown, string][] => [
      [`a missing ${field}`, [without(field)], `has no ${field}`],
      [`a blank ${field}`, [{ ...show, [field]: " " }], `has no ${field}`],
    ]),
    ["a repeated key", [show, show], "is in the collection twice"],
    ["missing performances", [without("performances")], "no list of performances"],
    ["a time with a zone", [at("2099-01-10T11:00Z")], "isn't a time like"],
    ["a time with seconds", [at("2099-01-10T11:00:00")], "isn't a time like"],
    ["a time after a space", [at("2099-01-10 11:00")], "isn't a time like"],
    ["a day without a time", [at("2099-01-10")], "isn't a time like"],
    ["hour 24", [at("2099-01-10T24:00")], "isn't a time like"],
    ["an empty time", [at(null)], "isn't a time like"],
    ["a day that doesn't exist", [at("2099-02-30T11:00")], "out of range"],
    [
      "a time that the clocks skip",
      [at("2099-03-29T03:30")],
      "doesn't exist in Sofia",
    ],
    ["a time before the period", [at("2098-12-31T23:59")], "outside the period"],
    ["a time after the period", [at("2099-04-01T00:00")], "outside the period"],
    ["events that are no list", { events: [show] }, "must be an array"],
    ["no events at all", null, "must be an array"],
  ])("%s", async (_case, events, message) => {
    const source = newSource();

    const { error } = await collect(source, events);

    expect(error?.message).toContain(message);
    expect(await storedEvents(source)).toEqual([]);
  });

  test.each<[string, object, string]>([
    ["an empty source", { collected_source: "" }, "needs a source"],
    ["a blank source", { collected_source: " " }, "needs a source"],
    ["a missing source", { collected_source: null }, "needs a source"],
    ["an empty period", { until_day: "2099-01-01" }, "must be before"],
    ["a period without a start", { from_day: null }, "must be before"],
    ["a period without an end", { until_day: null }, "must be before"],
  ])("%s", async (_case, options, message) => {
    const { error } = await collect(newSource(), [], options);

    expect(error?.message).toContain(message);
  });

  test("one invalid event leaves everything as it was", async () => {
    const source = newSource();
    await collect(source, [show]);
    const before = await storedEvents(source);

    // The valid ones come first, so they were already written when it failed.
    const { error } = await collect(source, [
      { ...show, title: "Test new", performances: ["2099-01-12T11:00"] },
      { ...show, key: "2/hall" },
      { ...show, key: "3/hall", category: "circus" },
    ]);

    expect(error?.message).toContain("events_category_known");
    expect(await storedEvents(source)).toEqual(before);
  });
});

describe("breaking a rule of the table", () => {
  test("a changed event is named", async () => {
    const source = newSource();
    await collect(source, [show]);
    await runSql(`update public.events set age_max = 5
      where source = '${source}'`);
    const before = await storedEvents(source);

    const { error } = await collect(source, [
      { ...show, key: "0/hall" },
      { ...show, age_min: 6 },
    ]);

    expect(error?.code).toBe("23514");
    expect(error?.message).toContain('Event "1/hall"');
    expect(error?.message).toContain("events_age_range_ordered");
    expect(await storedEvents(source)).toEqual(before);
  });

  test("a new event is named", async () => {
    const source = newSource();

    const { error } = await collect(source, [{ ...show, category: "circus" }]);

    expect(error?.code).toBe("23514");
    expect(error?.message).toContain('Event "1/hall"');
    expect(error?.message).toContain("events_category_known");
    expect(await storedEvents(source)).toEqual([]);
  });
});

describe("removing what the source removed", () => {
  // 11:00 in Sofia is 09:00 in UTC on all of these January days.
  const january = (day: number) =>
    `2099-01-${String(day).padStart(2, "0")}T11:00`;
  const inUtc = (day: number) => january(day).replace("T11:00", "T09:00Z");
  const days = (first: number, last: number) =>
    Array.from({ length: last - first + 1 }, (_, n) => first + n);
  const playing = (key: string, ...on: number[]) => ({
    ...show,
    key,
    performances: on.map(january),
  });

  test("a moved performance is only at its new time", async () => {
    const source = newSource();
    await collect(source, [show]);
    const moved = ["2099-01-10T12:00", "2099-01-11T11:00"];

    const { data, error } = await collect(source, [
      { ...show, performances: moved },
    ]);

    expect(error).toBeNull();
    expect(data).toEqual({
      events_added: 0,
      events_changed: 0,
      performances_added: 1,
      performances_removed: 1,
      performances_kept: 1,
    });
    expect(await storedEvents(source)).toMatchObject([
      { performances: ["2099-01-10T10:00Z", "2099-01-11T09:00Z"] },
    ]);
  });

  test.each([
    ["is missing from the programme", []],
    ["is listed without performances", [playing("1/hall")]],
  ])("a show that %s keeps its page", async (_case, listed) => {
    // The list shows an event that two sources have only once.
    await runSql(removeTestEvents[0]);
    const source = newSource();
    await collect(source, [playing("1/hall", 10), playing("2/hall", 10, 11)]);
    const [{ id }, { id: otherId }] = await storedEvents(source);
    const visitor = visitorClient();
    const idsInList = async () => {
      // The list leaves out what was checked years before the asked moment.
      await runSql(`update public.events set checked_at = '2099-01-10 00:00Z'
        where source = '${source}'`);
      const cards = await visitor.rpc("upcoming_event_cards", {
        as_of: "2099-01-10T00:00:00Z",
        page_size: 100,
        page_offset: 0,
      });
      expect(cards.error).toBeNull();
      return (cards.data as { event_id: string }[]).map(
        (card) => card.event_id,
      );
    };
    expect(await idsInList()).toEqual(expect.arrayContaining([id, otherId]));

    const { data, error } = await collect(source, [
      ...listed,
      playing("2/hall", 10, 11),
    ]);

    expect(error).toBeNull();
    expect(data).toMatchObject({
      performances_removed: 1,
      performances_kept: 2,
    });
    const idsAfter = await idsInList();
    expect(idsAfter).not.toContain(id);
    expect(idsAfter).toContain(otherId);
    const page = await visitor.rpc("event_details", {
      wanted_id: id,
      as_of: "2099-01-01T00:00:00Z",
    });
    expect(page).toMatchObject({
      error: null,
      data: [{ title: "Test show", performances: [] }],
    });
  });

  test("the time of the check stays for an event that is missing", async () => {
    const source = newSource();
    await collect(source, [playing("1/hall", 10), playing("2/hall", 10)]);
    await runSql(`update public.events set checked_at = '2026-01-01 00:00Z'
      where source = '${source}'`);
    const [missing, listed] = await storedEvents(source);

    await collect(source, [playing("2/hall", 10)]);

    const [missingAfter, listedAfter] = await storedEvents(source);
    expect(missingAfter).toEqual({ ...missing, performances: [] });
    expect(listedAfter.checked_at).not.toBe(listed.checked_at);
  });

  test("events of another source or of none are unchanged", async () => {
    const [source, otherSource] = [newSource(), newSource()];
    await collect(source, [show]);
    await collect(otherSource, [show]);
    const typedIn = "00000000-0000-4000-8000-000000000501";
    const removeTypedIn = `delete from public.events where id = '${typedIn}'`;
    const readTypedIn = () =>
      selectSql(`select e.*, p.starts_at from public.events e
        join public.event_performances p on p.event_id = e.id
        where e.id = '${typedIn}'`);

    try {
      await runSql(
        removeTypedIn,
        `insert into public.events (id, title, category)
          values ('${typedIn}', 'Test typed in', 'other')`,
        `insert into public.event_performances (event_id, starts_at)
          values ('${typedIn}', '2099-01-10 11:00+02')`,
      );
      const before = [await storedEvents(otherSource), await readTypedIn()];

      const { data } = await collect(source, [], { accept_fewer: true });

      expect(data).toMatchObject({ performances_removed: 2 });
      expect([await storedEvents(otherSource), await readTypedIn()]).toEqual(
        before,
      );
      expect(before[1]).toHaveLength(1);
    } finally {
      await runSql(removeTypedIn);
    }
  });

  test("performances that have started stay and don't count", async () => {
    const source = newSource();
    await collect(source, [playing("1/hall", 10, 11, 12)]);
    await runSql(`insert into public.event_performances (event_id, starts_at)
      select e.id, day from public.events e,
        generate_series('2020-01-01 09:00Z'::timestamptz, '2020-01-10 09:00Z',
          '1 day') as day
      where e.source = '${source}'`);
    const before = await storedEvents(source);
    const fromThePast = { from_day: "2020-01-01" };

    // Two of three, though only two of 13 with the past ones.
    const refused = await collect(source, [playing("1/hall", 10)], fromThePast);

    expect(refused.error?.code).toBe("KE001");
    expect(await storedEvents(source)).toEqual(before);

    const { data } = await collect(
      source,
      [playing("1/hall", 10, 11)],
      fromThePast,
    );

    expect(data).toMatchObject({
      performances_removed: 1,
      performances_kept: 2,
    });
    const [{ performances }] = await storedEvents(source);
    expect(performances).toHaveLength(12);
  });

  test("performances outside the period stay and don't count", async () => {
    const source = newSource();
    const inApril = ["2099-04-01T00:00", "2099-04-02T11:00", "2099-04-03T11:00"];
    const before = ["2098-12-31T23:59"];
    const wide = { from_day: "2098-12-01", until_day: "2099-05-01" };
    const all = [...before, january(10), january(11), ...inApril];
    await collect(source, [{ ...show, performances: all }], wide);

    // Both of two, though only two of six with those outside.
    const refused = await collect(source, []);
    expect(refused.error?.code).toBe("KE001");

    const { data } = await collect(source, [playing("1/hall", 10)]);

    expect(data).toMatchObject({
      performances_removed: 1,
      performances_kept: 1,
    });
    expect(await storedEvents(source)).toMatchObject([
      {
        performances: [
          "2098-12-31T21:59Z",
          inUtc(10),
          "2099-03-31T21:00Z",
          "2099-04-02T08:00Z",
          "2099-04-03T08:00Z",
        ],
      },
    ]);
  });

  test("a programme that is suddenly almost empty changes nothing", async () => {
    const source = newSource();
    await collect(source, [
      playing("1/hall", ...days(1, 10)),
      playing("2/hall", ...days(1, 10)),
    ]);
    // Hidden events count like the others.
    await runSql(`update public.events set is_published = false
      where source = '${source}' and source_key = '2/hall'`);
    const before = await storedEvents(source);
    const almostEmpty = [
      { ...playing("1/hall", ...days(1, 5)), title: "Test new" },
      playing("3/hall", ...days(1, 5)),
    ];

    const { data, error } = await collect(source, almostEmpty);

    expect(data).toBeNull();
    expect(error?.code).toBe("KE001");
    expect(error?.message).toContain("15 of 20");
    expect(await storedEvents(source)).toEqual(before);

    // Leaving the answer out isn't accepting.
    const unanswered = await collect(source, almostEmpty, {
      accept_fewer: null,
    });
    expect(unanswered.error?.code).toBe("KE001");
  });

  test("a programme that is almost empty can be accepted by hand", async () => {
    const source = newSource();
    await collect(source, [playing("1/hall", ...days(1, 20))]);

    const { data, error } = await collect(
      source,
      [playing("1/hall", ...days(1, 5))],
      { accept_fewer: true },
    );

    expect(error).toBeNull();
    expect(data).toMatchObject({
      performances_removed: 15,
      performances_kept: 5,
    });
    expect(await storedEvents(source)).toMatchObject([
      { performances: days(1, 5).map(inUtc) },
    ]);
  });

  test("removing exactly half needs no acceptance", async () => {
    const source = newSource();
    await collect(source, [playing("1/hall", ...days(1, 4))]);

    const { data, error } = await collect(source, [playing("1/hall", 1, 2)]);

    expect(error).toBeNull();
    expect(data).toMatchObject({
      performances_removed: 2,
      performances_kept: 2,
    });
  });
});
