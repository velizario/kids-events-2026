import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { runSql, selectSql, temporaryUser, visitorClient } from "./database";

type Performance = { starts_at: string; ends_at: string | null };

type Details = {
  event_id: string;
  title: string;
  category: string;
  area: string | null;
  age_min: number | null;
  age_max: number | null;
  price_min: number | null;
  price_max: number | null;
  description: string | null;
  venue: string | null;
  address: string | null;
  organiser: string | null;
  organiser_url: string | null;
  performances: Performance[];
  last_performance: Performance | null;
  checked_at: string | null;
  unchecked_since: string | null;
};

// Fixed IDs, so that leftovers of an interrupted run are removed too.
const id = (n: number) =>
  `00000000-0000-4000-8000-0000000005${String(n).padStart(2, "0")}`;

const removeTestEvents = `delete from public.events
  where id::text like '${id(0).slice(0, -2)}%'`;

const complete = id(1);
const unpublished = id(2);
const unknown = id(3);
const severalDays = id(4);
const partlyPast = id(5);
const over = id(6);
const neverDated = id(7);
const unknownEnd = id(8);
const mixed = id(9);
const collected = id(10);

// All in January 2098, where 3 January is a Friday. Sofia is at +02 then.
const performances: [id: string, start: string, end?: string][] = [
  [complete, "2098-01-10 11:00+02", "2098-01-10 12:00+02"],
  [unpublished, "2098-01-10 11:00+02"],

  // Stored out of order.
  [severalDays, "2098-01-04 11:00+02"],
  [severalDays, "2098-01-03 16:00+02"],
  [severalDays, "2098-01-03 11:00+02"],

  [partlyPast, "2098-01-03 11:00+02", "2098-01-03 12:00+02"],
  [partlyPast, "2098-01-04 11:00+02"],

  [over, "2098-01-02 11:00+02", "2098-01-02 12:00+02"],
  [over, "2098-01-01 11:00+02"],

  [unknownEnd, "2098-01-06 11:00+02"],

  // A known end, no end, past midnight, and as long as one may be.
  [mixed, "2098-01-20 11:00+02", "2098-01-20 12:00+02"],
  [mixed, "2098-01-20 16:00+02"],
  [mixed, "2098-01-21 22:00+02", "2098-01-22 01:00+02"],
  [mixed, "2098-01-23 10:00+02", "2098-01-24 10:00+02"],
];

const user = temporaryUser();
let signedIn: SupabaseClient;

beforeAll(async () => {
  await runSql(
    removeTestEvents,
    `insert into public.events
      (id, title, category, area, age_min, age_max, price_min, price_max,
        description, venue, address, organiser, organiser_url, is_published)
      values ('${complete}', 'Test complete', 'theatre', 'Център', 3, 7, 7.5,
        12, 'Test description', 'Test venue', 'Test address', 'Test organiser',
        'https://example.org/test', true)`,
    `insert into public.events (id, title, category, is_published)
      select v.id::uuid, 'Test dates', 'other', true
      from (values ('${severalDays}'), ('${partlyPast}'), ('${over}'),
        ('${neverDated}'), ('${unknownEnd}'), ('${mixed}')) as v (id)`,
    `insert into public.events
      (id, title, category, source, source_key, checked_at, is_published)
      values ('${collected}', 'Test collected', 'theatre', 'test-details', '1',
        '2097-12-23 05:17+02', true)`,
    `insert into public.events (id, title, category)
      values ('${unpublished}', 'Test unpublished', 'other')`,
    `insert into public.event_performances (event_id, starts_at, ends_at)
      values ${performances
        .map(([e, s, end]) => `('${e}', '${s}', ${end ? `'${end}'` : "null"})`)
        .join(", ")}`,
  );
  signedIn = await user.signIn();
});

afterAll(async () => {
  try {
    await runSql(removeTestEvents);
  } finally {
    await user.remove();
  }
});

async function details(
  wanted_id: string,
  as_of: string,
  client = visitorClient(),
) {
  const { data, error } = await client.rpc("event_details", {
    wanted_id,
    as_of,
  });
  expect(error).toBeNull();
  return data as Details[];
}

const starts = (performances: Performance[]) =>
  performances.map((p) => p.starts_at);

describe.each([
  { who: "a visitor", client: () => visitorClient() },
  { who: "a signed-in user", client: () => signedIn },
])("$who", ({ client }) => {
  const before = "2098-01-01T00:00:00+02:00";

  test("Published event: gets its details and dates", async () => {
    const performance = {
      starts_at: "2098-01-10T09:00:00Z",
      ends_at: "2098-01-10T10:00:00Z",
    };

    expect(await details(complete, before, client())).toEqual([
      {
        event_id: complete,
        title: "Test complete",
        category: "theatre",
        area: "Център",
        age_min: 3,
        age_max: 7,
        price_min: 7.5,
        price_max: 12,
        description: "Test description",
        venue: "Test venue",
        address: "Test address",
        organiser: "Test organiser",
        organiser_url: "https://example.org/test",
        performances: [performance],
        last_performance: performance,
        checked_at: null,
        unchecked_since: null,
        is_cancelled: false,
      },
    ]);
  });

  test("Collected event: gets when it was last checked", async () => {
    const [event] = await details(collected, before, client());

    expect(event).toHaveProperty("checked_at", expect.any(String));
    expect(new Date(event.checked_at!).toISOString()).toBe(
      "2097-12-23T03:17:00.000Z",
    );
  });

  test("Unpublished event: gets nothing", async () => {
    expect(await details(unpublished, before, client())).toEqual([]);
  });

  test("Unknown event: gets nothing", async () => {
    expect(await details(unknown, before, client())).toEqual([]);
  });

  test("Several days: gets all dates, earliest first", async () => {
    const [event] = await details(severalDays, before, client());

    expect(starts(event.performances)).toEqual([
      "2098-01-03T09:00:00Z",
      "2098-01-03T14:00:00Z",
      "2098-01-04T09:00:00Z",
    ]);
    expect(event.last_performance).toEqual({
      starts_at: "2098-01-04T09:00:00Z",
      ends_at: null,
    });
  });

  test("Some dates have passed: gets only what remains", async () => {
    const [event] = await details(
      partlyPast,
      "2098-01-04T10:00:00+02:00",
      client(),
    );

    expect(event.performances).toEqual([
      { starts_at: "2098-01-04T09:00:00Z", ends_at: null },
    ]);
  });

  test("Event is over: gets no dates, and the last one", async () => {
    const [event] = await details(over, "2098-01-03T10:00:00+02:00", client());

    expect(event.performances).toEqual([]);
    expect(event.last_performance).toEqual({
      starts_at: "2098-01-02T09:00:00Z",
      ends_at: "2098-01-02T10:00:00Z",
    });
  });

  test("Event that never had a date: gets the event without dates", async () => {
    expect(await details(neverDated, before, client())).toMatchObject([
      { event_id: neverDated, performances: [], last_performance: null },
    ]);
  });
});

test("a performance without an end leaves when it starts", async () => {
  const [before] = await details(unknownEnd, "2098-01-06T10:59:59+02:00");
  const [atTheStart] = await details(unknownEnd, "2098-01-06T11:00:00+02:00");

  expect(starts(before.performances)).toEqual(["2098-01-06T09:00:00Z"]);
  expect(atTheStart.performances).toEqual([]);
});

test("times don't depend on the time zone of the session", async () => {
  const { data, error } = await visitorClient()
    .rpc("event_details", {
      wanted_id: complete,
      as_of: "2098-01-01T00:00:00Z",
    })
    .setHeader("Prefer", "timezone=America/Los_Angeles");

  const performance = {
    starts_at: "2098-01-10T09:00:00Z",
    ends_at: "2098-01-10T10:00:00Z",
  };
  expect(error).toBeNull();
  expect(data).toMatchObject([
    { performances: [performance], last_performance: performance },
  ]);
});

// The rule for what remains is written twice in SQL; this keeps them the same.
test.each([
  // Before all, at and after a known end, and at a start without one.
  ["2098-01-20T10:00:00+02:00", 4],
  ["2098-01-20T11:30:00+02:00", 4],
  ["2098-01-20T12:00:00+02:00", 3],
  ["2098-01-20T15:59:59+02:00", 3],
  ["2098-01-20T16:00:00+02:00", 2],
  // Running past midnight.
  ["2098-01-22T00:30:00+02:00", 2],
  ["2098-01-22T01:00:00+02:00", 1],
  // Just before and at the end of the longest one.
  ["2098-01-24T09:59:59.999999+02:00", 1],
  ["2098-01-24T10:00:00+02:00", 0],
])("agrees with the list at %s", async (as_of, remaining) => {
  const [event] = await details(mixed, as_of);
  const { data, error } = await visitorClient().rpc("upcoming_event_cards", {
    as_of,
    page_size: 100,
    page_offset: 0,
  });

  expect(error).toBeNull();
  const listed = (data as { event_id: string; performances: Performance[] }[])
    .filter((card) => card.event_id === mixed)
    .flatMap((card) => card.performances);
  expect(event.performances).toEqual(listed);
  expect(listed).toHaveLength(remaining);
});

test("only visitors and signed-in users have the right to call it", async () => {
  // `to_regprocedure` gives null for a missing function, not an error.
  const roles = await selectSql(`
    select rolname from pg_roles
    where rolname in ('anon', 'authenticated', 'service_role')
      and has_function_privilege(oid,
        to_regprocedure('public.event_details(uuid, timestamptz)'), 'execute')
    order by rolname
  `);

  expect(roles).toEqual([{ rolname: "anon" }, { rolname: "authenticated" }]);
});
