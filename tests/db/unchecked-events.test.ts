import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { runSql, visitorClient } from "./database";

// Fixed IDs, so that leftovers of an interrupted run are removed too.
const id = (n: number) =>
  `00000000-0000-4000-8000-0000000012${String(n).padStart(2, "0")}`;

const removeTestEvents = `delete from public.events
  where id::text like '${id(0).slice(0, -2)}%'`;

// Every event is on 25 December 2096 and was checked at another moment.
const now = "2096-12-20T10:00:00Z";
const checks = {
  yesterday: [id(1), "2096-12-19 10:00+00"],
  threeDaysAgo: [id(2), "2096-12-17 10:00+00"],
  justOverThree: [id(3), "2096-12-17 09:59:59+00"],
  tenDaysAgo: [id(4), "2096-12-10 10:00+00"],
  justOverTen: [id(5), "2096-12-10 09:59:59+00"],
  elevenDaysAgo: [id(6), "2096-12-09 10:00+00"],
} as const;
const notCollected = id(7);
/** The last one by title, so it is on the second page if there are two. */
const last = id(8);

beforeAll(async () => {
  await runSql(
    removeTestEvents,
    ...Object.entries(checks).map(
      ([name, [eventId, checkedAt]]) => `insert into public.events
        (id, title, category, area, source, source_key, checked_at,
          is_published)
        values ('${eventId}', 'Test A ${name}', 'theatre', 'Банкя',
          'test-unchecked', '${name}', '${checkedAt}', true)`,
    ),
    `insert into public.events (id, title, category, area, is_published)
      values ('${notCollected}', 'Test A typed in', 'theatre', 'Банкя', true),
        ('${last}', 'Test B last', 'theatre', 'Банкя', true)`,
    `insert into public.event_performances (event_id, starts_at)
      select e.id, '2096-12-25 11:00+02' from public.events as e
      where e.id::text like '${id(0).slice(0, -2)}%'`,
  );
});

afterAll(() => runSql(removeTestEvents));

type Row = { event_id: string; unchecked_since: string | null };

async function list(asOf = now, options: Record<string, unknown> = {}) {
  const { data, error } = await visitorClient().rpc("upcoming_event_cards", {
    as_of: asOf,
    page_size: 100,
    page_offset: 0,
    ...options,
  });
  expect(error).toBeNull();
  return data as Row[];
}

async function details(eventId: string, asOf = now) {
  const { data, error } = await visitorClient().rpc("event_details", {
    wanted_id: eventId,
    as_of: asOf,
  });
  expect(error).toBeNull();
  return (data as Row[])[0];
}

const moment = (text: string | null) => text && new Date(text).toISOString();

describe("the list", () => {
  test("marks what wasn't checked for more than 3 days", async () => {
    const since = Object.fromEntries(
      (await list()).map((row) => [row.event_id, moment(row.unchecked_since)]),
    );

    expect(since[checks.yesterday[0]]).toBeNull();
    expect(since[checks.threeDaysAgo[0]]).toBeNull();
    expect(since[checks.justOverThree[0]]).toBe("2096-12-17T09:59:59.000Z");
    expect(since[checks.tenDaysAgo[0]]).toBe("2096-12-10T10:00:00.000Z");
  });

  test("leaves out what wasn't checked for more than 10 days", async () => {
    const ids = (await list()).map((row) => row.event_id);

    expect(ids).toContain(checks.tenDaysAgo[0]);
    expect(ids).not.toContain(checks.justOverTen[0]);
    expect(ids).not.toContain(checks.elevenDaysAgo[0]);
  });

  test("leaves them out with a filter too", async () => {
    const ids = (await list(now, { in_area: "Банкя" })).map(
      (row) => row.event_id,
    );

    expect(ids).toContain(checks.tenDaysAgo[0]);
    expect(ids).not.toContain(checks.justOverTen[0]);
  });

  test("never marks an event without a source, or leaves it out", async () => {
    const row = (await list()).find((row) => row.event_id === notCollected);

    expect(row).toMatchObject({ unchecked_since: null });
  });

  // An event that is left out takes no place on a page.
  test("has full pages", async () => {
    const first = await list(now, { page_size: 5 });
    const second = await list(now, { page_size: 5, page_offset: 5 });

    expect(first).toHaveLength(5);
    expect(second[0]?.event_id).toBe(last);
  });

  test("has events again once they are checked", async () => {
    const [eventId, before] = checks.elevenDaysAgo;
    const check = (at: string) =>
      runSql(
        `update public.events set checked_at = '${at}' where id = '${eventId}'`,
      );
    await check("2096-12-20 09:00+00");
    try {
      const row = (await list()).find((row) => row.event_id === eventId);
      expect(row).toMatchObject({ unchecked_since: null });
    } finally {
      await check(before);
    }
  });
});

describe("an event's own page", () => {
  test("agrees with the list", async () => {
    for (const card of await list()) {
      const event = await details(card.event_id);
      expect(event?.unchecked_since).toBe(card.unchecked_since);
    }
  });

  test("gets the event after it left the list", async () => {
    const event = await details(checks.elevenDaysAgo[0]);

    expect(moment(event!.unchecked_since)).toBe("2096-12-09T10:00:00.000Z");
  });

  test("says nothing about one without a source", async () => {
    expect(await details(notCollected)).toMatchObject({
      unchecked_since: null,
    });
  });
});
