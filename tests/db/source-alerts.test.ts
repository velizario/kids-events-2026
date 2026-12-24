import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  jobClient,
  runAndUndo,
  runSql,
  selectSql,
  temporaryUser,
  visitorClient,
} from "./database";

// Every source starts like this, so that all records can be found.
const SOURCE = "test-alerts";
const OTHER = `${SOURCE}-other`;
const removeAll = [
  `delete from public.events where source like '${SOURCE}%'`,
  `delete from public.collection_sources where name like '${SOURCE}%'`,
];

const KEY = randomBytes(32).toString("hex");
const hash = createHash("sha256").update(KEY).digest("hex");
const setKey = `perform public.set_site_key('${hash}')`;

const visitor = visitorClient();
const user = temporaryUser();
let signedIn: SupabaseClient;
let job: SupabaseClient;
let keyBefore: string | null;

beforeAll(async () => {
  const [row] = await selectSql(
    "select encode(key_hash, 'hex') as hash from public.site_keys",
  );
  keyBefore = (row?.hash as string | undefined) ?? null;
  await runSql(...removeAll, setKey);
  signedIn = await user.signIn();
  job = await jobClient();
});

afterAll(async () => {
  try {
    await runSql(
      ...removeAll,
      keyBefore
        ? `perform public.set_site_key('${keyBefore}')`
        : "delete from public.site_keys",
    );
  } finally {
    await user.remove();
  }
});

/** SQL that sets when a source was last collected. */
const collectedAgo = (ago: string, source = SOURCE) =>
  `insert into public.collection_sources
    (name, last_success_at, is_enabled, enabled_at)
    values ('${source}', now() - interval '${ago}', true, '2020-01-01')
    on conflict (name) do update set last_success_at = excluded.last_success_at`;

type Alert = {
  id: string;
  kind: string;
  attempt: number;
  source: string;
  last_success_at: string;
};

const TAKE = `select coalesce(jsonb_agg(a), '[]')
  from jsonb_array_elements(public.take_due_alerts('${KEY}')) as a
  where a ->> 'source' like '${SOURCE}%'`;
/** Remembers what the site gets now, as one more run. */
const take = `runs := runs || jsonb_build_array((${TAKE}))`;
const ownAlerts = `public.source_alerts where source like '${SOURCE}%'`;
const makeDue = `update ${ownAlerts.replace(" where", " set next_attempt_at = now() where")}`;
const markSent = `perform public.record_alert_result('${KEY}', id, true, null)
  from ${ownAlerts} and sent_at is null`;

/** Runs the statements, undoes them and returns what each `take` gave. */
async function runs(...statements: string[]) {
  const { runs } = (await runAndUndo(
    "runs jsonb := '[]';",
    statements,
    "jsonb_build_object('runs', runs)",
  )) as { runs: Alert[][] };
  return runs;
}
const kinds = (run: Alert[]) => run.map((alert) => alert.kind);

describe("when a source is quiet", () => {
  test.each([
    ["35 hours 59 minutes", []],
    ["36 hours 1 minute", ["quiet"]],
    ["9 days 23 hours 59 minutes", ["quiet"]],
    ["10 days 1 minute", ["hidden"]],
  ])("for %s: %s", async (ago, expected) => {
    const [run] = await runs(collectedAgo(ago), take);

    expect(kinds(run)).toEqual(expected);
  });

  test("the site gets the source and its last collection in UTC", async () => {
    const [run] = await runs(
      `insert into public.collection_sources
        (name, last_success_at, is_enabled, enabled_at)
        values ('${SOURCE}', '2026-01-10 05:17+02', true, '2020-01-01')`,
      "set local time zone 'Asia/Tokyo'",
      take,
    );

    expect(run).toEqual([
      {
        id: expect.any(String),
        kind: "hidden",
        attempt: 1,
        source: SOURCE,
        last_success_at: "2026-01-10T03:17:00Z",
      },
    ]);
  });

  test("Scheduled collection never started: one email, not more", async () => {
    const [first, second] = await runs(
      collectedAgo("2 days"),
      take,
      markSent,
      makeDue,
      take,
    );

    expect(kinds(first)).toEqual(["quiet"]);
    expect(second).toEqual([]);
  });

  test("Events leave the list: one more email", async () => {
    // Ten days pass, by moving the source and its alert back together.
    const pass = [
      `update public.source_alerts
        set quiet_since = quiet_since - interval '9 days'
        where source = '${SOURCE}'`,
      `update public.collection_sources
        set last_success_at = last_success_at - interval '9 days'
        where name = '${SOURCE}'`,
    ];
    const [first, second, third] = await runs(
      collectedAgo("2 days"),
      take,
      markSent,
      ...pass,
      take,
      markSent,
      makeDue,
      take,
    );

    expect(kinds(first)).toEqual(["quiet"]);
    expect(kinds(second)).toEqual(["hidden"]);
    expect(third).toEqual([]);
  });

  test("an unsent first email makes way for the second", async () => {
    const [, second] = await runs(
      collectedAgo("2 days"),
      take,
      `update public.source_alerts
        set quiet_since = quiet_since - interval '9 days'
        where source = '${SOURCE}'`,
      `update public.collection_sources
        set last_success_at = last_success_at - interval '9 days'
        where name = '${SOURCE}'`,
      makeDue,
      take,
    );

    expect(kinds(second)).toEqual(["hidden"]);
  });

  test("Works again before the email went out: nothing is sent", async () => {
    const [, second] = await runs(
      collectedAgo("2 days"),
      take,
      collectedAgo("1 minute"),
      makeDue,
      take,
    );

    expect(second).toEqual([]);
  });

  test("Quiet again: a new email", async () => {
    const [first, second] = await runs(
      collectedAgo("3 days"),
      take,
      markSent,
      collectedAgo("2 days"),
      take,
    );

    expect(kinds(second)).toEqual(["quiet"]);
    expect(second[0].id).not.toBe(first[0].id);
  });

  test("Stopped on purpose: no more emails, and not quiet", async () => {
    const [before, after, quiet] = await runs(
      collectedAgo("2 days"),
      take,
      // As the guide says.
      `delete from public.collection_sources where name = '${SOURCE}'`,
      take,
      `runs := runs || jsonb_build_array((
        select coalesce(jsonb_agg(q), '[]') from public.quiet_sources() as q
        where q.source = '${SOURCE}'))`,
    );

    expect(before).toHaveLength(1);
    expect(after).toEqual([]);
    expect(quiet).toEqual([]);
  });

  test("each source has its own email", async () => {
    const [run] = await runs(
      collectedAgo("2 days"),
      collectedAgo("11 days", OTHER),
      take,
    );

    expect(run.map(({ source, kind }) => `${source} ${kind}`).sort()).toEqual([
      `${SOURCE} quiet`,
      `${OTHER} hidden`,
    ].sort());
  });
});

describe("trying again", () => {
  test("comes after growing pauses of at most a day", async () => {
    const plan = `plan := plan || jsonb_build_array((
      select extract(epoch from next_attempt_at - now())::integer
      from ${ownAlerts}))`;
    const { plan: seconds } = (await runAndUndo(
      "runs jsonb := '[]'; plan jsonb := '[]';",
      [
        collectedAgo("2 days"),
        ...Array.from({ length: 7 }, () => [take, plan, makeDue]).flat(),
      ],
      "jsonb_build_object('plan', plan)",
    )) as { plan: number[] };

    const hour = 3600;
    expect(seconds).toEqual([
      300, 900, hour, 4 * hour, 12 * hour, 24 * hour, 24 * hour,
    ]);
  });

  test("a failed one keeps its ID, counts and stores a short code", async () => {
    const fail = (problem: string) =>
      `perform public.record_alert_result('${KEY}', id, false, '${problem}')
        from ${ownAlerts}`;
    const note = `runs := runs || jsonb_build_array((
      select last_problem from ${ownAlerts}))`;
    const [first, code, waiting, second, unknown] = (await runs(
      collectedAgo("2 days"),
      take,
      fail("status_500"),
      note,
      take,
      makeDue,
      take,
      fail("somebody@example.test"),
      note,
    )) as [Alert[], unknown, Alert[], Alert[], unknown];

    expect(code).toBe("status_500");
    expect(waiting).toEqual([]);
    expect(second).toMatchObject([{ id: first[0].id, attempt: 2 }]);
    expect(unknown).toBe("unknown");
  });

  test("two runs at once don't get the same one", async () => {
    await runSql(collectedAgo("2 days"));
    try {
      const answers = await Promise.all(
        Array.from({ length: 4 }, () =>
          visitor.rpc("take_due_alerts", { site_key: KEY }),
        ),
      );
      const own = answers.flatMap(({ data, error }) => {
        expect(error).toBeNull();
        return (data as Alert[]).filter(({ source }) => source === SOURCE);
      });
      expect(own).toHaveLength(1);
    } finally {
      await runSql(...removeAll);
    }
  });
});

describe("a collection", () => {
  const collect = (events: object[], options: object = {}) =>
    job.rpc("store_collection", {
      collected_source: SOURCE,
      from_day: "2094-01-01",
      until_day: "2094-04-01",
      collected_events: events,
      ...options,
    });
  const lastSuccess = async () => {
    const [row] = await selectSql(`select last_success_at,
      last_success_at > now() - interval '1 minute' as is_new
      from public.collection_sources where name = '${SOURCE}'`);
    return row;
  };
  const show = (...days: number[]) => ({
    key: "1",
    title: "Test show",
    category: "theatre",
    venue: "Test hall",
    address: "ul. Testova 1",
    organiser: "Test theatre",
    organiser_url: "https://example.org/show",
    performances: days.map((day) => `2094-01-${day}T11:00`),
  });

  test("Nothing new: counts, also with an empty programme", async () => {
    try {
      await runSql(collectedAgo("2 days"));
      expect((await collect([])).error).toBeNull();
      expect(await lastSuccess()).toMatchObject({ is_new: true });

      expect((await collect([show(10)])).error).toBeNull();
      await runSql(collectedAgo("2 days"));
      expect((await collect([show(10)])).error).toBeNull();
      expect(await lastSuccess()).toMatchObject({ is_new: true });
    } finally {
      await runSql(...removeAll);
    }
  });

  test("Refused as suspicious: doesn't count", async () => {
    try {
      await runSql(collectedAgo("2 days"));
      expect((await collect([show(10, 11, 12)])).error).toBeNull();
      await runSql(collectedAgo("2 days"));
      const before = await lastSuccess();

      expect((await collect([show(10)])).error).toMatchObject({
        code: "KE001",
      });

      expect(await lastSuccess()).toEqual(before);
    } finally {
      await runSql(...removeAll);
    }
  });
});

test("a source from before the migration has its newest check", async () => {
  const migration = readFileSync(
    new URL(
      "../../supabase/migrations/20261224150000_source_alerts.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const backfill = /insert into public\.collection_sources[^;]*group by[^;]*/
    .exec(migration)![0]
    // Others are there already.
    .replace("group by", `and source = '${SOURCE}' group by`);
  const { found } = (await runAndUndo(
    "found jsonb;",
    [
      `insert into public.events
        (title, category, source, source_key, checked_at)
        values ('Test', 'other', '${SOURCE}', '1', '2026-01-01 00:00Z'),
          ('Test', 'other', '${SOURCE}', '2', '2026-01-02 00:00Z')`,
      backfill,
      `found := (select jsonb_agg(last_success_at = '2026-01-02 00:00Z')
        from public.collection_sources where name = '${SOURCE}')`,
    ],
    "jsonb_build_object('found', found)",
  )) as { found: boolean[] };

  expect(found).toEqual([true]);
});

describe("quiet sources for the daily check", () => {
  test("are those without a success for more than 36 hours", async () => {
    await runSql(
      collectedAgo("35 hours 59 minutes"),
      collectedAgo("36 hours 1 minute", OTHER),
    );
    try {
      const { data, error } = await job.rpc("quiet_sources");
      expect(error).toBeNull();
      const own = (data as { source: string }[]).filter(({ source }) =>
        source.startsWith(SOURCE),
      );
      expect(own).toEqual([
        { source: OTHER, last_success_at: expect.any(String) },
      ]);
    } finally {
      await runSql(...removeAll);
    }
  });
});

describe("Someone else asks", () => {
  const roles = [
    ["a visitor", () => visitor],
    ["a signed-in user", () => signedIn],
    ["the collection job", () => job],
  ] as const;

  test.each(roles)("%s can't reach the tables", async (_who, client) => {
    for (const [table, column] of [
      ["collection_sources", "name"],
      ["source_alerts", "source"],
    ]) {
      const from = () => client().from(table);
      const row = { [column]: SOURCE };
      for (const { error } of [
        await from().select(),
        await from().insert(row),
        await from().update(row).eq(column, SOURCE),
        await from().delete().eq(column, SOURCE),
      ]) {
        expect(error).toMatchObject({ code: "42501" });
      }
    }
  });

  test.each(roles)("%s without the key gets no emails", async (_who, client) => {
    for (const key of [randomUUID(), "", null]) {
      const taken = await client().rpc("take_due_alerts", { site_key: key });
      expect(taken.error).toMatchObject({ code: "42501" });
      const recorded = await client().rpc("record_alert_result", {
        site_key: key,
        alert_id: randomUUID(),
        was_sent: true,
        problem: null,
      });
      expect(recorded.error).toMatchObject({ code: "42501" });
    }
  });

  test.each(roles.slice(0, 2))(
    "%s doesn't learn which sources are quiet",
    async (_who, client) => {
      const { error } = await client().rpc("quiet_sources");
      expect(error).toMatchObject({ code: "42501" });
    },
  );
});
