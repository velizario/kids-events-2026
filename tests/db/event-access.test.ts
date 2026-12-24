import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  jobClient,
  runSql,
  selectSql,
  temporaryUser,
  visitorClient,
} from "./database";

// Fixed IDs, so that leftovers of an interrupted run are removed too. The dates
// are far off, so that real and sample events can't interfere.
const id = (n: number) =>
  `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;

const published = id(1);
const unpublished = id(2);
const bare = id(3);
const deleted = id(4);
const refused = id(5);
const allEvents = [published, unpublished, bare, deleted, refused];

const list = (ids: string[]) => ids.map((value) => `'${value}'`).join(", ");

// The source of what these tests collect.
const source = "test-access";

const removeTestEvents = [
  `delete from public.events
    where id in (${list(allEvents)}) or source = '${source}'`,
  `delete from public.collection_sources where name = '${source}'`,
];

// Made up, as all test data is.
const details = {
  description: "A test description",
  venue: "Test venue",
  address: "ul. Testova 1",
  organiser: "Test organiser",
  organiser_url: "https://example.org/events",
};
const detailColumns = Object.keys(details).join(", ");

async function storedRows() {
  const [rows] = await selectSql(`
    select
      (select json_agg(e order by e.id) from public.events e
        where e.id in (${list(allEvents)})) as events,
      (select json_agg(p order by p.starts_at, p.event_id)
        from public.event_performances p
        where p.event_id in (${list(allEvents)})) as performances
  `);
  return rows;
}

const storeCollection = (client: SupabaseClient) =>
  client.rpc("store_collection", {
    collected_source: source,
    from_day: "2090-01-01",
    until_day: "2090-02-01",
    collected_events: [
      {
        key: "1/hall",
        title: "Test collected",
        category: "theatre",
        ...details,
        performances: ["2090-01-07T11:00", "2090-01-08T11:00"],
      },
    ],
  });

const collected = () =>
  selectSql(`
    select e.title, count(p.id)::int as performances from public.events e
    left join public.event_performances p on p.event_id = e.id
    where e.source = '${source}' group by e.id
  `);

const user = temporaryUser();
let signedIn: SupabaseClient;

beforeAll(async () => {
  await runSql(
    ...removeTestEvents,
    `insert into public.collection_sources (name, is_enabled)
      values ('${source}', true)`,
    `insert into public.events (id, title, category, is_published) values
      ('${published}', 'Test published', 'theatre', true),
      ('${deleted}', 'Test deleted', 'other', true)`,
    // Not saying whether these are published.
    `insert into public.events (id, title, category) values
      ('${unpublished}', 'Test unpublished', 'concert'),
      ('${bare}', 'Test bare', 'workshop')`,
    // Saturday, Sunday and Wednesday.
    `insert into public.event_performances (event_id, starts_at) values
      ('${published}', '2090-01-07 11:00+02'),
      ('${published}', '2090-01-08 11:00+02'),
      ('${published}', '2090-01-11 11:00+02'),
      ('${unpublished}', '2090-01-07 12:00+02'),
      ('${bare}', '2090-01-07 13:00+02'),
      ('${deleted}', '2090-01-07 14:00+02')`,
    // `bare` stays without them.
    `update public.events set (${detailColumns}) =
      (${list(Object.values(details))})
      where id in ('${published}', '${unpublished}')`,
  );
  signedIn = await user.signIn();
});

afterAll(async () => {
  try {
    await runSql(...removeTestEvents);
  } finally {
    await user.remove();
  }
});

describe("stored records", () => {
  test("an event with several performances is stored once", async () => {
    const [counts] = await selectSql(`
      select
        (select count(*) from public.events where id = '${published}')::int
          as events,
        (select count(*) from public.event_performances
          where event_id = '${published}')::int as performances
    `);

    expect(counts).toEqual({ events: 1, performances: 3 });
  });

  test("details that are not known stay empty", async () => {
    const rows = await selectSql(`
      select e.area, e.age_min, e.age_max, e.price_min, e.price_max, p.ends_at
      from public.events e
      join public.event_performances p on p.event_id = e.id
      where e.id = '${bare}'
    `);

    expect(rows).toEqual([
      {
        area: null,
        age_min: null,
        age_max: null,
        price_min: null,
        price_max: null,
        ends_at: null,
      },
    ]);
  });

  test("an event stored without the five details has them empty", async () => {
    const rows = await selectSql(
      `select ${detailColumns} from public.events where id = '${bare}'`,
    );

    expect(rows).toEqual([
      {
        description: null,
        venue: null,
        address: null,
        organiser: null,
        organiser_url: null,
      },
    ]);
  });

  test("deleting an event deletes its performances", async () => {
    await runSql(`delete from public.events where id = '${deleted}'`);

    const [counts] = await selectSql(`
      select count(*)::int as performances from public.event_performances
      where event_id = '${deleted}'
    `);

    expect(counts).toEqual({ performances: 0 });
  });

  test("a new event is unpublished", async () => {
    const [event] = await selectSql(
      `select is_published from public.events where id = '${unpublished}'`,
    );

    expect(event).toEqual({ is_published: false });
  });
});

describe.each([
  { who: "a visitor", client: () => visitorClient() },
  { who: "a signed-in user", client: () => signedIn },
])("$who", ({ client }) => {
  test("reads a published event and its performances", async () => {
    const events = await client()
      .from("events")
      .select("id, title")
      .eq("id", published);
    const performances = await client()
      .from("event_performances")
      .select("event_id")
      .eq("event_id", published);

    expect(events.error).toBeNull();
    expect(events.data).toEqual([{ id: published, title: "Test published" }]);
    expect(performances.error).toBeNull();
    expect(performances.data).toHaveLength(3);
  });

  test("doesn't get an unpublished event or its performances", async () => {
    const events = await client().from("events").select("id");
    const performances = await client()
      .from("event_performances")
      .select("event_id");
    const byId = await client()
      .from("events")
      .select("id")
      .eq("id", unpublished);
    const performancesById = await client()
      .from("event_performances")
      .select("id")
      .eq("event_id", unpublished);

    expect(events.error).toBeNull();
    expect(events.data).toContainEqual({ id: published });
    expect(events.data).not.toContainEqual({ id: unpublished });
    expect(performances.error).toBeNull();
    expect(performances.data).not.toContainEqual({ event_id: unpublished });
    expect(byId).toMatchObject({ error: null, data: [] });
    expect(performancesById).toMatchObject({ error: null, data: [] });
  });

  test("reads the five details of a published event", async () => {
    const event = await client()
      .from("events")
      .select(detailColumns)
      .eq("id", published);

    expect(event.error).toBeNull();
    expect(event.data).toEqual([details]);
  });

  test("gets none of the details of an unpublished event", async () => {
    const event = await client()
      .from("events")
      .select(detailColumns)
      .eq("id", unpublished);

    expect(event).toMatchObject({ error: null, data: [] });
  });

  test("can't change any of the five details", async () => {
    const before = await storedRows();

    for (const column of Object.keys(details)) {
      const { error } = await client()
        .from("events")
        .update({ [column]: "https://example.org/changed" })
        .eq("id", published);

      expect(error?.code, column).toBe("42501");
    }
    expect(await storedRows()).toEqual(before);
  });

  test("can't add, change or delete events or performances", async () => {
    const before = await storedRows();
    const events = () => client().from("events");
    const performances = () => client().from("event_performances");

    const attempts = {
      addEvent: await events().insert({
        id: refused,
        title: "Test refused",
        category: "other",
        is_published: true,
      }),
      changeEvent: await events()
        .update({ title: "Test changed" })
        .eq("id", published),
      deleteEvent: await events().delete().eq("id", published),
      addPerformance: await performances().insert({
        event_id: published,
        starts_at: "2090-02-01T10:00:00Z",
      }),
      changePerformance: await performances()
        .update({ starts_at: "2090-02-02T10:00:00Z" })
        .eq("event_id", published),
      deletePerformance: await performances()
        .delete()
        .eq("event_id", published),
    };

    for (const [attempt, { error }] of Object.entries(attempts)) {
      // 42501: Postgres refuses for lack of rights.
      expect(error?.code, attempt).toBe("42501");
    }
    expect(await storedRows()).toEqual(before);
  });

  test("can't store a collection", async () => {
    const { error } = await storeCollection(client());

    expect(error?.code).toBe("42501");
    expect(await collected()).toEqual([]);
  });
});

describe("the collection job", () => {
  let job: SupabaseClient;

  beforeAll(async () => {
    job = await jobClient();
  });

  test("stores a collection", async () => {
    const { error } = await storeCollection(job);

    expect(error).toBeNull();
    expect(await collected()).toEqual([
      { title: "Test collected", performances: 2 },
    ]);
  });

  test("can't read or change events or performances directly", async () => {
    const before = await storedRows();
    const events = () => job.from("events");
    const performances = () => job.from("event_performances");

    const attempts = {
      readEvents: await events().select("id"),
      addEvent: await events().insert({
        id: refused,
        title: "Test refused",
        category: "other",
      }),
      changeEvent: await events()
        .update({ title: "Test changed" })
        .eq("id", published),
      deleteEvent: await events().delete().eq("id", published),
      readPerformances: await performances().select("id"),
      addPerformance: await performances().insert({
        event_id: published,
        starts_at: "2090-02-01T10:00:00Z",
      }),
      changePerformance: await performances()
        .update({ starts_at: "2090-02-02T10:00:00Z" })
        .eq("event_id", published),
      deletePerformance: await performances()
        .delete()
        .eq("event_id", published),
    };

    for (const [attempt, { error }] of Object.entries(attempts)) {
      expect(error?.code, attempt).toBe("42501");
    }
    expect(await storedRows()).toEqual(before);
  });
});
