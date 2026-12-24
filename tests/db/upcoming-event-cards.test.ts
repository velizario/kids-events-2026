import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { runSql, selectSql, temporaryUser, visitorClient } from "./database";

type Card = {
  event_id: string;
  day: string;
  title: string;
  category: string;
  area: string | null;
  age_min: number | null;
  age_max: number | null;
  price_min: number | null;
  price_max: number | null;
  performances: { starts_at: string; ends_at: string | null }[];
  is_match: boolean;
  unchecked_since: string | null;
};

// Fixed IDs, so that leftovers of an interrupted run are removed too.
const id = (n: number) =>
  `00000000-0000-4000-8000-0000000003${String(n).padStart(2, "0")}`;

const removeTestEvents = `delete from public.events
  where id::text like '${id(0).slice(0, -2)}%'`;

// Every scenario has its own events and its own days in 2099, whose weekdays
// are those of 2026. Sofia is at +02 in winter and at +03 in summer.
const friday = id(1);
const saturday = id(2);
const wednesday = id(3);
const unpublished = id(4);
const sameOnFriday = id(5);
const sameOnSaturday = id(6);
const thursdayMorning = id(7);
const thursdayAfternoon = id(8);
const fridayMorning = id(9);
const yabalka = id(10);
const agantse = id(11);
const latin = id(12);
const twinFirst = id(13);
const twinSecond = id(14);
const afterMidnight = id(15);
const springDay = id(16);
const autumnDay = id(17);
const several = id(18);
const knownEnd = id(19);
const unknownEnd = id(20);
const twoPerformances = id(21);
const betweenThem = id(22);
const pastMidnight = id(23);
const daily = id(24);
const longest = id(25);

const events: [id: string, title: string][] = [
  [friday, "Test Friday"],
  [saturday, "Test Saturday"],
  [wednesday, "Test Wednesday"],
  [thursdayMorning, "Test Thursday morning"],
  [thursdayAfternoon, "Test Thursday afternoon"],
  [fridayMorning, "Test Friday morning"],
  // Stored in an order that is wrong for the list.
  [latin, "Zoo"],
  [yabalka, "Ябълка"],
  [agantse, "Агънце"],
  [twinSecond, "Test twin"],
  [twinFirst, "Test twin"],
  [afterMidnight, "Test after midnight"],
  [springDay, "Test spring"],
  [autumnDay, "Test autumn"],
  [several, "Test several"],
  [knownEnd, "Test known end"],
  [unknownEnd, "Test unknown end"],
  [twoPerformances, "Test A two performances"],
  [betweenThem, "Test B between them"],
  [pastMidnight, "Test past midnight"],
  [daily, "Test daily"],
  [longest, "Test longest"],
];

const performances: [id: string, start: string, end?: string][] = [
  [friday, "2099-12-25 11:00+02"],
  [saturday, "2099-12-26 11:00+02"],
  [wednesday, "2100-01-06 11:00+02"],
  [unpublished, "2099-12-25 11:00+02"],

  [sameOnFriday, "2099-12-11 11:00+02", "2099-12-11 12:00+02"],
  [sameOnSaturday, "2099-12-12 11:00+02", "2099-12-12 12:00+02"],

  [fridayMorning, "2099-12-04 10:00+02"],
  [thursdayAfternoon, "2099-12-03 16:00+02"],
  [thursdayMorning, "2099-12-03 10:30+02"],

  [latin, "2099-11-27 11:00+02"],
  [yabalka, "2099-11-27 11:00+02"],
  [agantse, "2099-11-27 11:00+02"],
  [twinSecond, "2099-11-27 12:00+02"],
  [twinFirst, "2099-11-27 12:00+02"],

  [afterMidnight, "2099-11-21 00:30+02"],

  // Sundays when the clocks change, and close to the midnights around them.
  [springDay, "2099-03-29 00:30+02"],
  [springDay, "2099-03-29 11:00+03"],
  [springDay, "2099-03-30 00:30+03"],
  [autumnDay, "2099-10-25 00:30+03"],
  // 03:30 comes twice that night.
  [autumnDay, "2099-10-25 03:30+02"],
  [autumnDay, "2099-10-25 03:30+03"],
  [autumnDay, "2099-10-25 11:00+02"],
  [autumnDay, "2099-10-25 23:30+02"],
  [autumnDay, "2099-10-26 00:30+02"],

  [several, "2099-11-14 11:00+02"],
  [several, "2099-11-13 16:00+02"],
  [several, "2099-11-13 11:00+02"],

  [knownEnd, "2099-11-06 11:00+02", "2099-11-06 12:00+02"],
  [unknownEnd, "2099-11-06 11:00+02"],

  [twoPerformances, "2099-11-07 11:00+02", "2099-11-07 12:00+02"],
  [twoPerformances, "2099-11-07 16:00+02", "2099-11-07 17:00+02"],
  [betweenThem, "2099-11-07 15:00+02"],

  [pastMidnight, "2099-11-20 22:00+02", "2099-11-21 01:00+02"],

  // As long as a performance may be.
  [longest, "2099-10-05 10:00+03", "2099-10-06 10:00+03"],
];

const user = temporaryUser();
let signedIn: SupabaseClient;

beforeAll(async () => {
  const values = (rows: (string | undefined)[][]) =>
    rows
      .map((row) => `(${row.map((v) => (v ? `'${v}'` : "null")).join(", ")})`)
      .join(", ");

  await runSql(
    removeTestEvents,
    `insert into public.events (id, title, category, is_published)
      select v.id::uuid, v.title, 'other', true
      from (values ${values(events)}) as v (id, title)`,
    `insert into public.events (id, title, category)
      values ('${unpublished}', 'Test unpublished', 'other')`,
    `insert into public.events
      (id, title, category, area, age_min, age_max, price_min, price_max,
        is_published)
      select v.id::uuid, 'Test same', 'theatre', 'Център', 3, 7, 7.5, 12, true
      from (values ('${sameOnFriday}'), ('${sameOnSaturday}')) as v (id)`,
    `insert into public.event_performances (event_id, starts_at, ends_at)
      select v.id::uuid, v.starts_at::timestamptz, v.ends_at::timestamptz
      from (values ${values(performances.map(([e, s, end]) => [e, s, end]))})
        as v (id, starts_at, ends_at)`,
    // 110 cards after everything else.
    `insert into public.event_performances (event_id, starts_at)
      select '${daily}', '2101-01-01 10:00+00'::timestamptz + n * interval '24 hours'
      from generate_series(0, 109) as n`,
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

async function page(
  as_of: string | null,
  page_size: number | null,
  page_offset: number | null,
  client = visitorClient(),
) {
  const { data, error } = await client.rpc("upcoming_event_cards", {
    as_of,
    page_size,
    page_offset,
  });
  expect(error).toBeNull();
  return data as Card[];
}

/** The cards of these events, in list order, without those of other tests. */
async function cardsOf(ids: string[], as_of: string, client?: SupabaseClient) {
  const cards = await page(as_of, 100, 0, client);
  return cards.filter((card) => ids.includes(card.event_id));
}

const places = (cards: Card[]) =>
  cards.map((card) => [card.event_id, card.day]);

/** Day and UTC start times of each card. */
const times = (cards: Card[]) =>
  cards.map((card) => [card.day, card.performances.map((p) => p.starts_at)]);

describe.each([
  { who: "a visitor", client: () => visitorClient() },
  { who: "a signed-in user", client: () => signedIn },
])("$who", ({ client }) => {
  test("gets published events on any day, soonest first", async () => {
    const cards = await cardsOf(
      [friday, saturday, wednesday, unpublished],
      "2099-12-24T10:00:00+02:00",
      client(),
    );

    expect(places(cards)).toEqual([
      [friday, "2099-12-25"],
      [saturday, "2099-12-26"],
      [wednesday, "2100-01-06"],
    ]);
  });
});

test("only visitors and signed-in users have the right to call it", async () => {
  const roles = await selectSql(`
    select rolname from pg_roles
    where rolname in ('anon', 'authenticated', 'service_role')
      and has_function_privilege(oid,
        'public.upcoming_event_cards(timestamptz, integer, integer, smallint[],
          text[], smallint, text[], text, numeric)', 'execute')
    order by rolname
  `);

  expect(roles).toEqual([{ rolname: "anon" }, { rolname: "authenticated" }]);
});

describe("details", () => {
  test("are the same on a Friday and a Saturday", async () => {
    const cards = await cardsOf(
      [sameOnFriday, sameOnSaturday],
      "2099-12-10T10:00:00+02:00",
    );

    const details = {
      title: "Test same",
      category: "theatre",
      area: "Център",
      age_min: 3,
      age_max: 7,
      price_min: 7.5,
      price_max: 12,
      is_match: true,
      unchecked_since: null,
    };
    expect(cards).toEqual([
      {
        ...details,
        event_id: sameOnFriday,
        day: "2099-12-11",
        performances: [
          { starts_at: "2099-12-11T09:00:00Z", ends_at: "2099-12-11T10:00:00Z" },
        ],
      },
      {
        ...details,
        event_id: sameOnSaturday,
        day: "2099-12-12",
        performances: [
          { starts_at: "2099-12-12T09:00:00Z", ends_at: "2099-12-12T10:00:00Z" },
        ],
      },
    ]);
  });

  test("that are not known are empty", async () => {
    const [card] = await cardsOf([friday], "2099-12-24T10:00:00+02:00");

    expect(card).toEqual({
      event_id: friday,
      day: "2099-12-25",
      title: "Test Friday",
      category: "other",
      area: null,
      age_min: null,
      age_max: null,
      price_min: null,
      price_max: null,
      is_match: true,
      unchecked_since: null,
      performances: [{ starts_at: "2099-12-25T09:00:00Z", ends_at: null }],
    });
  });

  test("don't depend on the time zone of the session", async () => {
    const { data, error } = await visitorClient()
      .rpc("upcoming_event_cards", {
        as_of: "2099-11-20T23:00:00+02:00",
        page_size: 1,
        page_offset: 0,
      })
      .setHeader("Prefer", "timezone=America/Los_Angeles");

    expect(error).toBeNull();
    expect(data).toMatchObject([
      {
        event_id: pastMidnight,
        day: "2099-11-20",
        performances: [
          { starts_at: "2099-11-20T20:00:00Z", ends_at: "2099-11-20T23:00:00Z" },
        ],
      },
    ]);
  });
});

describe("order", () => {
  test("is by day, then by time", async () => {
    const cards = await cardsOf(
      [fridayMorning, thursdayAfternoon, thursdayMorning],
      "2099-12-02T10:00:00+02:00",
    );

    expect(places(cards)).toEqual([
      [thursdayMorning, "2099-12-03"],
      [thursdayAfternoon, "2099-12-03"],
      [fridayMorning, "2099-12-04"],
    ]);
  });

  test("of the same start time is by title in Bulgarian", async () => {
    const cards = await cardsOf(
      [yabalka, agantse, latin],
      "2099-11-26T10:00:00+02:00",
    );

    // Bulgarian order puts Cyrillic before Latin; most others don't.
    expect(cards.map((card) => card.title)).toEqual([
      "Агънце",
      "Ябълка",
      "Zoo",
    ]);
  });

  test("of the same time and title is by ID", async () => {
    const cards = await cardsOf(
      [twinFirst, twinSecond],
      "2099-11-26T10:00:00+02:00",
    );

    expect(cards.map((card) => card.event_id)).toEqual([twinFirst, twinSecond]);
  });
});

describe("days", () => {
  test("follow Sofia time", async () => {
    const cards = await cardsOf([afterMidnight], "2099-11-19T10:00:00+02:00");

    expect(times(cards)).toEqual([["2099-11-21", ["2099-11-20T22:30:00Z"]]]);
  });

  test("are right when summer time starts", async () => {
    const cards = await cardsOf([springDay], "2099-03-27T10:00:00+02:00");

    expect(times(cards)).toEqual([
      ["2099-03-29", ["2099-03-28T22:30:00Z", "2099-03-29T08:00:00Z"]],
      ["2099-03-30", ["2099-03-29T21:30:00Z"]],
    ]);
  });

  test("are right when summer time ends", async () => {
    const cards = await cardsOf([autumnDay], "2099-10-23T10:00:00+03:00");

    expect(times(cards)).toEqual([
      [
        "2099-10-25",
        [
          "2099-10-24T21:30:00Z",
          "2099-10-25T00:30:00Z",
          "2099-10-25T01:30:00Z",
          "2099-10-25T09:00:00Z",
          "2099-10-25T21:30:00Z",
        ],
      ],
      ["2099-10-26", ["2099-10-25T22:30:00Z"]],
    ]);
  });
});

describe("performances", () => {
  test("of one day share a card, earliest first", async () => {
    const cards = await cardsOf([several], "2099-11-12T10:00:00+02:00");

    expect(times(cards)).toEqual([
      ["2099-11-13", ["2099-11-13T09:00:00Z", "2099-11-13T14:00:00Z"]],
      ["2099-11-14", ["2099-11-14T09:00:00Z"]],
    ]);
  });

  test("with a known end stay until then", async () => {
    const during = await cardsOf([knownEnd], "2099-11-06T11:20:00+02:00");
    const atTheEnd = await cardsOf([knownEnd], "2099-11-06T12:00:00+02:00");

    expect(places(during)).toEqual([[knownEnd, "2099-11-06"]]);
    expect(atTheEnd).toEqual([]);
  });

  test("without an end time leave when they start", async () => {
    const before = await cardsOf([unknownEnd], "2099-11-06T10:59:59+02:00");
    const atTheStart = await cardsOf([unknownEnd], "2099-11-06T11:00:00+02:00");
    const after = await cardsOf([unknownEnd], "2099-11-06T11:20:00+02:00");

    expect(places(before)).toEqual([[unknownEnd, "2099-11-06"]]);
    expect(atTheStart).toEqual([]);
    expect(after).toEqual([]);
  });

  test("that have ended leave the card and its place in the order", async () => {
    const ids = [twoPerformances, betweenThem];
    const morning = await cardsOf(ids, "2099-11-07T10:00:00+02:00");
    const afternoon = await cardsOf(ids, "2099-11-07T13:00:00+02:00");

    expect(morning.map((card) => card.event_id)).toEqual([
      twoPerformances,
      betweenThem,
    ]);
    expect(afternoon.map((card) => card.event_id)).toEqual([
      betweenThem,
      twoPerformances,
    ]);
    expect(afternoon[1].performances).toEqual([
      { starts_at: "2099-11-07T14:00:00Z", ends_at: "2099-11-07T15:00:00Z" },
    ]);
  });

  test("of the longest allowed length stay until they end", async () => {
    const justBefore = await cardsOf(
      [longest],
      "2099-10-06T09:59:59.999999+03:00",
    );
    const atTheEnd = await cardsOf([longest], "2099-10-06T10:00:00+03:00");

    expect(places(justBefore)).toEqual([[longest, "2099-10-05"]]);
    expect(atTheEnd).toEqual([]);
  });

  test("past midnight stay under the day they started", async () => {
    const running = await cardsOf([pastMidnight], "2099-11-21T00:30:00+02:00");
    const ended = await cardsOf([pastMidnight], "2099-11-21T01:00:00+02:00");

    expect(places(running)).toEqual([[pastMidnight, "2099-11-20"]]);
    expect(ended).toEqual([]);
  });
});

describe("pages", () => {
  // Only the 110 daily cards are left at this moment.
  const asOf = "2101-01-01T00:00:00Z";
  const day = (n: number) =>
    new Date(Date.UTC(2101, 0, 1 + n)).toISOString().slice(0, 10);
  const days = (from: number, count: number) =>
    Array.from({ length: count }, (_, n) => day(from + n));

  test("have the asked size and start at the asked card", async () => {
    const first = await page(asOf, 25, 0);
    const second = await page(asOf, 25, 25);
    const last = await page(asOf, 25, 100);
    const afterTheLast = await page(asOf, 25, 110);

    expect(first.map((card) => card.day)).toEqual(days(0, 25));
    expect(second.map((card) => card.day)).toEqual(days(25, 25));
    expect(last.map((card) => card.day)).toEqual(days(100, 10));
    expect(afterTheLast).toEqual([]);
  });

  test("have at most 100 cards", async () => {
    const cards = await page(asOf, 1000, 0);

    expect(cards.map((card) => card.day)).toEqual(days(0, 100));
  });

  test.each([null, -1, 0])("of size %s are empty", async (size) => {
    expect(await page(asOf, size, 0)).toEqual([]);
  });

  test.each([null, -1])("from offset %s start at the first", async (offset) => {
    const cards = await page(asOf, 2, offset);

    expect(cards.map((card) => card.day)).toEqual(days(0, 2));
  });

  test("without a moment are empty", async () => {
    expect(await page(null, 25, 0)).toEqual([]);
  });
});
