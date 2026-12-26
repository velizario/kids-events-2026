import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { NO_FILTERS } from "../../app/domain/event-filters";
import { fetchEventPage } from "../../app/lib/events.server";
import { runSql, visitorClient } from "./database";

// Fixed IDs, so that leftovers of an interrupted run are removed too.
const id = (n: number) =>
  `00000000-0000-4000-8000-0000000004${String(n).padStart(2, "0")}`;

const removeTestEvents = `delete from public.events
  where id::text like '${id(0).slice(0, -2)}%'`;

const daily = id(1);
const detailed = id(2);

// 60 cards, one a day from 1 January 2102, which no other test file reaches.
// The first is the detailed event's, the rest are the daily event's.
const day = (n: number) =>
  new Date(Date.UTC(2102, 0, 1 + n)).toISOString().slice(0, 10);
const days = (from: number, count: number) =>
  Array.from({ length: count }, (_, n) => day(from + n));

/** Before all 60 cards. */
const allCards = new Date("2102-01-01T00:00:00Z");

beforeAll(async () => {
  await runSql(
    removeTestEvents,
    `insert into public.events
      (id, title, category, area, age_min, age_max, price_min, price_max,
        is_published)
      values ('${detailed}', 'Test detailed', 'theatre', 'Център', 3, 7, 7.5,
        12, true)`,
    `insert into public.events (id, title, category, is_published)
      values ('${daily}', 'Test daily', 'other', true)`,
    `insert into public.event_performances (event_id, starts_at, ends_at)
      values ('${detailed}', '2102-01-01 10:00+00', '2102-01-01 11:00+00')`,
    `insert into public.event_performances (event_id, starts_at)
      select '${daily}', '2102-01-01 10:00+00'::timestamptz + n * interval '24 hours'
      from generate_series(1, 59) as n`,
  );
});

afterAll(async () => {
  await runSql(removeTestEvents);
});

async function load(page: number, asOf: Date) {
  const { cards, hasMore } = await fetchEventPage(visitorClient(), page, asOf);
  return { days: cards.map((card) => card.day), hasMore };
}

describe("pages", () => {
  test("of 60 cards hold 25, 25 and 10", async () => {
    expect(await load(1, allCards)).toEqual({
      days: days(0, 25),
      hasMore: true,
    });
    expect(await load(2, allCards)).toEqual({
      days: days(25, 25),
      hasMore: true,
    });
    expect(await load(3, allCards)).toEqual({
      days: days(50, 10),
      hasMore: false,
    });
    expect(await load(4, allCards)).toEqual({ days: [], hasMore: false });
  });
});

describe("cards", () => {
  test("hold what a card shows", async () => {
    const { cards } = await fetchEventPage(visitorClient(), 1, allCards);

    expect(cards.slice(0, 2)).toEqual([
      {
        eventId: detailed,
        day: "2102-01-01",
        title: "Test detailed",
        category: "theatre",
        area: "Център",
        ageMin: 3,
        ageMax: 7,
        priceMin: 7.5,
        priceMax: 12,
        performances: [
          { startsAt: "2102-01-01T10:00:00Z", endsAt: "2102-01-01T11:00:00Z" },
        ],
      },
      {
        eventId: daily,
        day: "2102-01-02",
        title: "Test daily",
        category: "other",
        area: null,
        ageMin: null,
        ageMax: null,
        priceMin: null,
        priceMax: null,
        performances: [{ startsAt: "2102-01-02T10:00:00Z", endsAt: null }],
      },
    ]);
  });
});

test("cards: one that wasn't checked lately, and one that may not match", async () => {
  const unchecked = id(3);
  const unsure = id(4);
  // Before all the other cards, which other categories keep out of this list.
  await runSql(
    `insert into public.events
      (id, title, category, age_min, age_max, source, source_key, checked_at,
        is_published)
      values ('${unchecked}', 'Test unchecked', 'sport', 3, 7, 'test-cards', '1',
        '2101-05-27 05:00+00', true)`,
    `insert into public.events (id, title, category, is_published)
      values ('${unsure}', 'Test unsure', 'sport', true)`,
    `insert into public.event_performances (event_id, starts_at)
      values ('${unchecked}', '2101-06-03 10:00+00'),
        ('${unsure}', '2101-06-02 10:00+00')`,
  );
  const card = {
    category: "sport",
    area: null,
    priceMin: null,
    priceMax: null,
  };

  const page = await fetchEventPage(
    visitorClient(),
    1,
    new Date("2101-06-01T00:00:00Z"),
    undefined,
    { ...NO_FILTERS, age: 5, categories: ["sport"] },
  );

  expect(page).toEqual({
    cards: [
      {
        ...card,
        eventId: unchecked,
        day: "2101-06-03",
        title: "Test unchecked",
        ageMin: 3,
        ageMax: 7,
        performances: [{ startsAt: "2101-06-03T10:00:00Z", endsAt: null }],
        uncheckedSince: "2101-05-27",
      },
      // Later in the list although its day is earlier.
      {
        ...card,
        eventId: unsure,
        day: "2101-06-02",
        title: "Test unsure",
        ageMin: null,
        ageMax: null,
        performances: [{ startsAt: "2101-06-02T10:00:00Z", endsAt: null }],
        unsure: true,
      },
    ],
    hasMore: false,
  });
});

describe("a failure", () => {
  test("of the database is thrown with its code and message", async () => {
    // Too far to skip for the function's integer argument.
    const load = fetchEventPage(visitorClient(), 100_000_000, allCards);

    await expect(load).rejects.toMatchObject({
      code: "22003",
      message: expect.stringContaining("out of range"),
    });
  });
});
