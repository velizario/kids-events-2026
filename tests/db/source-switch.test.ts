import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import {
  jobClient,
  runAndUndo,
  runSql,
  selectSql,
  temporaryUser,
  visitorClient,
} from "./database";

// Every source starts like this, so that all records can be found.
const SOURCE = "test-switch";
const OTHER = `${SOURCE}-other`;
const NO_ROW = `${SOURCE}-without-a-row`;
const removeAll = [
  `delete from public.events
    where source like '${SOURCE}%' or title = 'Test switch sent'`,
  `delete from public.collection_sources where name like '${SOURCE}%'`,
];

const visitor = visitorClient();
const user = temporaryUser();
let signedIn: SupabaseClient;
let job: SupabaseClient;

const ids = {
  switched: randomUUID(),
  other: randomUUID(),
  noRow: randomUUID(),
  sent: randomUUID(),
};

const turn = (isOn: boolean) => `update public.collection_sources
  set is_enabled = ${isOn} where name = '${SOURCE}'`;

const event = (id: string, source: string | null) => [
  source
    ? `insert into public.events
        (id, title, category, is_published, source, source_key, checked_at)
        values ('${id}', 'Test switch', 'other', true, '${source}', '1', now())`
    : `insert into public.events (id, title, category, is_published)
        values ('${id}', 'Test switch sent', 'other', true)`,
  `insert into public.event_performances (event_id, starts_at)
    values ('${id}', '2094-01-10 09:00Z')`,
];

beforeAll(async () => {
  await runSql(...removeAll);
  signedIn = await user.signIn();
  job = await jobClient();
});

beforeEach(() =>
  runSql(
    ...removeAll,
    `insert into public.collection_sources (name, last_success_at, is_enabled)
      values ('${SOURCE}', now(), true), ('${OTHER}', now(), true)`,
    ...event(ids.switched, SOURCE),
    ...event(ids.other, OTHER),
    ...event(ids.noRow, NO_ROW),
    ...event(ids.sent, null),
  ),
);

afterAll(async () => {
  try {
    await runSql(...removeAll);
  } finally {
    await user.remove();
  }
});

describe("events of a source", () => {
  /** Which of the events the client finds, asked in every way there is. */
  async function visible(client: SupabaseClient) {
    const all = Object.values(ids);
    const events = await client.from("events").select("id").in("id", all);
    const performances = await client
      .from("event_performances")
      .select("event_id")
      .in("event_id", all);
    const cards = await client.rpc("upcoming_event_cards", {
      as_of: new Date().toISOString(),
      page_size: 1000,
      page_offset: 0,
    });
    const pages = await Promise.all(
      all.map((wanted_id) =>
        client.rpc("event_details", {
          wanted_id,
          as_of: new Date().toISOString(),
        }),
      ),
    );
    const names = (found: string[]) =>
      Object.entries(ids)
        .filter(([, id]) => found.includes(id))
        .map(([name]) => name);
    return [
      events.data!.map(({ id }) => id),
      performances.data!.map(({ event_id }) => event_id),
      cards.data!.map(({ event_id }: { event_id: string }) => event_id),
      pages.flatMap(({ data }) =>
        data!.map(({ event_id }: { event_id: string }) => event_id),
      ),
    ].map(names);
  }
  const everywhere = (...names: string[]) => Array(4).fill(names);

  test.each([
    ["a visitor", () => visitor],
    ["a signed-in user", () => signedIn],
  ])("Switched off, other events, switched on again: %s", async (_, client) => {
    const all = everywhere("switched", "other", "noRow", "sent");
    expect(await visible(client())).toEqual(all);

    await runSql(turn(false));
    expect(await visible(client())).toEqual(
      everywhere("other", "noRow", "sent"),
    );

    await runSql(turn(true));
    expect(await visible(client())).toEqual(all);
  });

  test("an unpublished one stays unpublished when its source is on", async () => {
    await runSql(
      `update public.events set is_published = false
        where id = '${ids.switched}'`,
    );

    expect(await visible(visitor)).toEqual(
      everywhere("other", "noRow", "sent"),
    );
  });
});

describe("collecting", () => {
  const collect = (collected_source: string) =>
    job.rpc("store_collection", {
      collected_source,
      from_day: "2094-01-01",
      until_day: "2094-04-01",
      collected_events: [],
      accept_fewer: true,
    });

  test("the job learns whether a source is on", async () => {
    const ask = async (source: string) =>
      (await job.rpc("source_is_enabled", { source })).data;

    expect(await ask(SOURCE)).toBe(true);
    expect(await ask(NO_ROW)).toBe(false);
    await runSql(turn(false));
    expect(await ask(SOURCE)).toBe(false);
  });

  test("Switched off while it is read: nothing is stored", async () => {
    await runSql(turn(false));

    expect((await collect(SOURCE)).error).toMatchObject({ code: "KE002" });

    const [row] = await selectSql(`select count(*)::integer as performances
      from public.event_performances where event_id = '${ids.switched}'`);
    expect(row).toEqual({ performances: 1 });
  });

  test("a source that nobody added isn't stored either", async () => {
    expect((await collect(NO_ROW)).error).toMatchObject({ code: "KE002" });
  });
});

describe("reminders", () => {
  /** The quiet sources and planned emails after these statements. */
  async function reminders(...statements: string[]) {
    return (await runAndUndo(
      "quiet jsonb; alerts jsonb;",
      [
        // The function under test asks for the key, which nobody knows.
        `create or replace function public.check_site_key(site_key text)
          returns void language sql set search_path = '' as ''`,
        ...statements,
        `quiet := (select coalesce(jsonb_agg(to_jsonb(q)), '[]')
          from public.quiet_sources() as q where q.source = '${SOURCE}')`,
        `alerts := (select coalesce(jsonb_agg(a), '[]')
          from jsonb_array_elements(public.take_due_alerts('')) as a
          where a ->> 'source' = '${SOURCE}')`,
      ],
      "jsonb_build_object('quiet', quiet, 'alerts', alerts)",
    )) as { quiet: object[]; alerts: object[] };
  }
  const since = (success: string, switchedOn: string) =>
    `update public.collection_sources
      set last_success_at = ${success}, enabled_at = ${switchedOn}
      where name = '${SOURCE}'`;
  const AGES_AGO = "now() - interval '20 days'";

  test("No reminders for a source that is off", async () => {
    expect(await reminders(since(AGES_AGO, AGES_AGO), turn(false))).toEqual({
      quiet: [],
      alerts: [],
    });
  });

  test("an unsent email is dropped when the source is switched off", async () => {
    expect(
      await reminders(
        since(AGES_AGO, AGES_AGO),
        "perform public.take_due_alerts('')",
        "update public.source_alerts set next_attempt_at = now()",
        turn(false),
      ),
    ).toEqual({ quiet: [], alerts: [] });
  });

  test("Switched on: there are 36 hours for the first collection", async () => {
    const off = [since(AGES_AGO, AGES_AGO), turn(false)];

    expect(await reminders(...off, turn(true))).toEqual({
      quiet: [],
      alerts: [],
    });
    // Saving a row that is on already doesn't start the time again.
    const { quiet } = await reminders(since(AGES_AGO, AGES_AGO), turn(true));
    expect(quiet).toHaveLength(1);
  });

  test("Switched on and never collected: the owner is told", async () => {
    const { quiet, alerts } = await reminders(since("null", AGES_AGO));

    expect(quiet).toEqual([{ source: SOURCE, last_success_at: null }]);
    expect(alerts).toMatchObject([{ kind: "quiet", last_success_at: null }]);
  });

  test("Switched on again after 10 days: its events aren't in the list", async () => {
    const { alerts } = await reminders(
      since(AGES_AGO, "now() - interval '2 days'"),
    );

    expect(alerts).toMatchObject([{ kind: "hidden" }]);
  });
});

test("the known sources are there, and only the first one is on", async () => {
  const rows = await selectSql(`select name, is_enabled
    from public.collection_sources
    where name in ('sofia-opera', 'sofia-theatre') order by name`);

  expect(rows).toEqual([
    { name: "sofia-opera", is_enabled: false },
    { name: "sofia-theatre", is_enabled: false },
  ]);
  const [{ found }] = await selectSql(`select count(*)::integer as found
    from public.collection_sources where name = 'sofia-puppet-theatre'`);
  expect(found).toBe(1);
});

test("a new source is off", async () => {
  await runSql(
    `insert into public.collection_sources (name) values ('${NO_ROW}')`,
  );
  const [row] = await selectSql(`select is_enabled, last_success_at
    from public.collection_sources where name = '${NO_ROW}'`);

  expect(row).toEqual({ is_enabled: false, last_success_at: null });
});

describe("Someone else", () => {
  test.each([
    ["a visitor", () => visitor],
    ["a signed-in user", () => signedIn],
    ["the collection job", () => job],
  ])("%s can't change the switch", async (_, client) => {
    const { error } = await client()
      .from("collection_sources")
      .update({ is_enabled: false })
      .eq("name", SOURCE);

    expect(error).toMatchObject({ code: "42501" });
  });

  test.each([
    ["a visitor", () => visitor],
    ["a signed-in user", () => signedIn],
  ])("%s can't ask whether a source is collected", async (_, client) => {
    const { error } = await client().rpc("source_is_enabled", {
      source: SOURCE,
    });

    expect(error).toMatchObject({ code: "42501" });
  });
});
