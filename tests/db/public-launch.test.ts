import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  jobClient,
  runAndUndo,
  runSql,
  selectSql,
  signInWithCode,
  visitorClient,
} from "./database";

const run = randomUUID().slice(0, 8);
const ADMIN = `admin-${run}@launch.example.test`;
const ANA = `ana-${run}@launch.example.test`;
const SOURCE = `test-launch-${run}`;
const KEY = randomBytes(32).toString("hex");
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

const ids: string[] = [];
const visitor = visitorClient();
let admin: SupabaseClient;
let ana: SupabaseClient;
let job: SupabaseClient;
let before: { key: string | null; admin: string | null };

async function add({
  title = `Обява ${run}`,
  published = true,
  source = null as string | null,
  starts = "now() + interval '10 days'",
} = {}) {
  const id = randomUUID();
  ids.push(id);
  await runSql(
    `insert into public.events
        (id, title, category, is_published, source, source_key, checked_at,
          organiser_url)
      values ('${id}', '${title}', 'theatre', ${published},
        ${source ? `'${source}', '${id}', now()` : "null, null, null"},
        'https://organiser.example.test/')`,
    `insert into public.event_performances (event_id, starts_at)
      values ('${id}', ${starts})`,
  );
  return id;
}

const reportArgs = (id: string, message: string | null = null, kind = "time") => ({
  site_key: KEY,
  wanted_id: id,
  kind,
  // PostgREST takes null, which the generated types don't say.
  message: message as string,
});
async function report(...args: Parameters<typeof reportArgs>) {
  const { data, error } = await visitor.rpc("report_event", reportArgs(...args));
  expect(error).toBeNull();
  return data;
}
const stored = (id: string) =>
  selectSql(
    `select kind, message from public.event_reports
      where event_id = '${id}' order by reported_at`,
  );
type Report = { id: string; event_id: string; kind: string };
type Use = {
  reports: (Report & { message: string | null; title: string })[];
  counts: Record<"week" | "month", Record<"visit" | "view" | "click", number>>;
};
const siteUse = async (client = admin) =>
  (await client.rpc("admin_site_use")) as { data: Use; error: unknown };

const CLEAN =
  "delete from public.event_reports; delete from public.accepted_reports";

beforeAll(async () => {
  const [row] = await selectSql(
    `select (select encode(key_hash, 'hex') from public.site_keys) as key,
      (select encode(email_hash, 'hex') from public.site_admins) as admin`,
  );
  before = row as typeof before;
  await runSql(
    `perform public.set_site_key('${sha256(KEY)}')`,
    `perform public.set_site_admin('${sha256(ADMIN)}')`,
    // They count for an hour, also those of an earlier run.
    "delete from public.accepted_reports",
    `insert into public.collection_sources
        (name, is_enabled, has_permission, last_success_at)
      values ('${SOURCE}', false, false, null)`,
  );
  admin = await signInWithCode(ADMIN);
  ana = await signInWithCode(ANA);
  job = await jobClient();
});
afterAll(async () => {
  await runSql(
    `delete from public.events where id = any ('{${ids.join(",")}}'::uuid[])`,
    "delete from public.accepted_reports",
    `delete from public.collection_sources where name = '${SOURCE}'`,
    `delete from auth.users where email like '%-${run}@launch.example.test'`,
    before.key
      ? `perform public.set_site_key('${before.key}')`
      : "delete from public.site_keys",
    before.admin
      ? `perform public.set_site_admin('${before.admin}')`
      : "perform public.set_site_admin(null)",
  );
});

describe("the events for search engines", () => {
  test("New event: exactly what the list shows, each once", async () => {
    const shown = await add();
    await runSql(
      `insert into public.event_performances (event_id, starts_at)
        values ('${shown}', now() + interval '12 days')`,
    );
    const others = [
      await add({ published: false }),
      await add({ starts: "now() - interval '2 days'" }),
      await add({ source: SOURCE }),
    ];
    const { data, error } = await visitor.rpc("upcoming_event_ids", {
      as_of: new Date().toISOString(),
    });
    expect(error).toBeNull();
    const found = data as string[];
    expect(found.filter((id) => id === shown)).toHaveLength(1);
    for (const id of others) expect(found).not.toContain(id);
  });

  test("more events than one page of the list", async () => {
    const result = await runAndUndo(
      "",
      [
        `insert into public.events (title, category, is_published)
          select '${run} много ' || n, 'other', true from generate_series(1, 230) as n`,
        `insert into public.event_performances (event_id, starts_at)
          select id, now() + interval '3 days' from public.events
          where title like '${run} много %'`,
      ],
      `jsonb_build_object('found', (
        select count(*) from unnest(public.upcoming_event_ids(now())) as id
        join public.events as e using (id) where e.title like '${run} много %'))`,
    );
    expect(result).toEqual({ found: 230 });
  });
});

describe("reports", () => {
  test("Wrong time: it is stored, and the event stays as it is", async () => {
    const id = await add();
    expect(await report(id, "Започва в 11:00")).toBe("stored");
    expect(await stored(id)).toEqual([
      { kind: "time", message: "Започва в 11:00" },
    ]);
    const { data } = await visitor.from("events").select("id").eq("id", id);
    expect(data).toEqual([{ id }]);
  });

  test("the same again, as after a lost answer, is stored once", async () => {
    const id = await add();
    for (const message of [null, null, "x", "x"]) {
      expect(await report(id, message)).toBe("stored");
    }
    expect(await stored(id)).toHaveLength(2);
  });

  test("Fourth report: the usual answer, and nothing is stored", async () => {
    const id = await add();
    for (const text of ["1", "2", "3", "4"]) {
      expect(await report(id, text)).toBe("stored");
    }
    expect(await stored(id)).toHaveLength(3);
  });

  test("Event isn't public: nothing is stored", async () => {
    for (const id of [
      randomUUID(),
      await add({ published: false }),
      await add({ source: SOURCE }),
    ]) {
      expect(await report(id)).toBe("not_found");
      expect(await stored(id)).toEqual([]);
    }
  });

  test("Too many in an hour: the 21st isn't stored", async () => {
    const id = await add();
    const result = await runAndUndo(
      "answers text[] := '{}';",
      [
        CLEAN,
        `insert into public.accepted_reports (accepted_at)
          select now() - interval '59 minutes' from generate_series(1, 19)`,
        `answers := answers || public.report_event('${KEY}', '${id}', 'time', '20')`,
        `answers := answers || public.report_event('${KEY}', '${id}', 'time', '21')`,
        // Its answer got lost.
        `answers := answers || public.report_event('${KEY}', '${id}', 'time', '20')`,
        // Closing reports makes no room for more emails.
        `delete from public.event_reports`,
        `answers := answers || public.report_event('${KEY}', '${id}', 'time', '21')`,
        `update public.accepted_reports
          set accepted_at = accepted_at - interval '2 minutes'`,
        `answers := answers || public.report_event('${KEY}', '${id}', 'time', '22')`,
      ],
      "jsonb_build_object('answers', answers)",
    );
    expect(result).toEqual({
      answers: ["stored", "too_many", "stored", "too_many", "stored"],
    });
  });

  test("nobody can read or change when reports came", async () => {
    for (const client of [visitor, ana, job]) {
      const { error } = await client.from("accepted_reports").select();
      expect(error?.code).toBe("42501");
    }
  });

  test("what isn't offered is refused, and never repeated in the error", async () => {
    const id = await add();
    for (const args of [
      reportArgs(id, "Тайна", "x-Тайна"),
      reportArgs(id, "Тайна".repeat(101)),
      reportArgs(id, "  "),
    ]) {
      const { error } = await visitor.rpc("report_event", args);
      expect(error?.code).toBe("22023");
      expect(JSON.stringify(error)).not.toContain("Тайна");
    }
    expect(await stored(id)).toEqual([]);
  });
});

describe("emails about reports", () => {
  const take = `runs := runs || jsonb_build_array(public.take_due_reports('${KEY}'))`;
  const runs = async (...statements: string[]) =>
    (
      (await runAndUndo(
        "runs jsonb := '[]';",
        [CLEAN, ...statements],
        "jsonb_build_object('runs', runs)",
      )) as { runs: Record<string, unknown>[][] }
    ).runs;
  const send = (id: string) =>
    `perform public.report_event('${KEY}', '${id}', 'price', 'По-скъпо е')`;

  test("New report: the site gets it once, with all that the email needs", async () => {
    const id = await add();
    const [first, second] = await runs(send(id), take, take);
    expect(first).toEqual([
      {
        id: expect.any(String),
        kind: "report",
        attempt: 1,
        problem: "price",
        message: "По-скъпо е",
        event_id: id,
        title: `Обява ${run}`,
        organiser_url: "https://organiser.example.test/",
      },
    ]);
    // The next try is after a pause.
    expect(second).toEqual([]);
  });

  test("Email service fails: another try, and none after it was sent", async () => {
    const id = await add();
    const due = "update public.event_reports set next_attempt_at = now()";
    const record = (wasSent: boolean) =>
      `perform public.record_report_result('${KEY}', id, ${wasSent}, 'no_answer')
        from public.event_reports`;
    const all = await runs(
      send(id), take, record(false), due, take, record(true), due, take,
    );
    expect(all.map((one) => one.map(({ attempt }) => attempt))).toEqual([
      [1],
      [2],
      [],
    ]);
  });
});

describe("reports that wait too long", () => {
  const waiting = async (id: string, change: string) =>
    (
      (await runAndUndo(
        "found integer;",
        [
          CLEAN,
          "delete from public.event_emails",
          send(id),
          `update public.event_reports set ${change}`,
          "found := (select emails_waiting from public.waiting_too_long())",
        ],
        "jsonb_build_object('found', found)",
      )) as { found: number }
    ).found;
  const send = (id: string) =>
    `perform public.report_event('${KEY}', '${id}', 'price', null)`;

  test("Email about a report is stuck: the daily check counts it", async () => {
    const id = await add();
    const old = "reported_at = now() - interval '7 hours'";
    expect(await waiting(id, old)).toBe(1);
    expect(await waiting(id, `${old}, sent_at = now()`)).toBe(0);
    expect(await waiting(id, "reported_at = now() - interval '5 hours'")).toBe(0);
  });
});

describe("the admin", () => {
  test("Closing: the oldest first, and a closed one is gone", async () => {
    const id = await add();
    await report(id, "първо", "cancelled");
    await report(id, "второ", "other");
    const own = async () =>
      (await siteUse()).data.reports.filter((one) => one.event_id === id);
    const [first, second] = await own();
    expect([first, second]).toMatchObject([
      { kind: "cancelled", message: "първо", title: `Обява ${run}` },
      { kind: "other", message: "второ" },
    ]);

    // Sent twice.
    for (let time = 0; time < 2; time++) {
      const { data, error } = await admin.rpc("admin_close_report", {
        report_id: first.id,
      });
      expect(error).toBeNull();
      expect(data).toBe("done");
    }
    expect((await own()).map(({ id }) => id)).toEqual([second.id]);
    expect(await stored(id)).toHaveLength(1);
  });

  test("Old report: it goes after 90 days by itself", async () => {
    const id = await add();
    const result = await runAndUndo(
      "",
      [
        CLEAN,
        `insert into public.event_reports (event_id, kind, message, reported_at)
          values ('${id}', 'time', 'old', now() - interval '90 days'),
            ('${id}', 'time', 'new', now() - interval '89 days')`,
        "perform public.delete_old_reports()",
      ],
      `jsonb_build_object('left', (select jsonb_agg(message) from public.event_reports))`,
    );
    expect(result).toEqual({ left: ["new"] });
    expect(
      await selectSql(
        "select schedule, active from cron.job where jobname = 'delete-old-reports'",
      ),
    ).toEqual([{ schedule: "0 3 * * *", active: true }]);
  });
});

describe("counts", () => {
  test("Parent opens an event: totals for today in Sofia, and nothing else", async () => {
    const result = await runAndUndo(
      "",
      [
        "delete from public.daily_counts",
        `perform public.count_visits('${KEY}', '{visit,view}')`,
        `perform public.count_visits('${KEY}', '{view}')`,
        `perform public.count_visits('${KEY}', '{click}')`,
      ],
      `jsonb_build_object('rows', (
        select jsonb_object_agg(c.kind, to_jsonb(c)) from public.daily_counts as c),
        'today', (now() at time zone 'Europe/Sofia')::date)`,
    );
    const { rows, today } = result as { rows: object; today: string };
    expect(rows).toEqual({
      visit: { day: today, kind: "visit", amount: 1 },
      view: { day: today, kind: "view", amount: 2 },
      click: { day: today, kind: "click", amount: 1 },
    });
  });

  test("an unknown kind is refused", async () => {
    const { error } = await visitor.rpc("count_visits", {
      site_key: KEY,
      kinds: ["view", "x"],
    });
    expect(error?.code).toBe("22023");
  });

  test("Admin looks: the last 7 and 30 days with today", async () => {
    const saved = await selectSql(
      "select day::text, kind, amount from public.daily_counts",
    );
    const day = (ago: number) =>
      `(now() at time zone 'Europe/Sofia')::date - ${ago}`;
    try {
      await runSql(
        "delete from public.daily_counts",
        `insert into public.daily_counts (day, kind, amount) values
          (${day(0)}, 'visit', 1), (${day(6)}, 'visit', 10),
          (${day(7)}, 'visit', 100), (${day(29)}, 'visit', 1000),
          (${day(30)}, 'visit', 10000), (${day(3)}, 'click', 5)`,
      );
      expect((await siteUse()).data.counts).toEqual({
        week: { visit: 11, view: 0, click: 5 },
        month: { visit: 1111, view: 0, click: 5 },
      });
    } finally {
      await runSql(
        "delete from public.daily_counts",
        ...saved.map(
          (one) =>
            `insert into public.daily_counts values ('${one.day}', '${one.kind}', ${one.amount})`,
        ),
      );
    }
  });
});

describe("who may do what", () => {
  test("Someone else: refused to read or close reports, or to see counts", async () => {
    const id = await add();
    await report(id);
    const [{ id: report_id }] = await selectSql(
      `select id from public.event_reports where event_id = '${id}'`,
    );
    for (const [client, code] of [
      [visitor, "42501"],
      [job, "42501"],
      [ana, "KE003"],
    ] as const) {
      expect((await client.rpc("admin_site_use")).error?.code).toBe(code);
      const closing = await client.rpc("admin_close_report", {
        report_id: report_id as string,
      });
      expect(closing.error?.code).toBe(code);
    }
    expect(await stored(id)).toHaveLength(1);
  });

  test("without the site's key nobody reports, counts or takes emails", async () => {
    const id = await add();
    for (const site_key of ["wrong", ""]) {
      for (const [name, args] of [
        ["report_event", { wanted_id: id, kind: "time", message: null }],
        ["count_visits", { kinds: ["view"] }],
        ["take_due_reports", {}],
        [
          "record_report_result",
          { report_id: id, was_sent: true, problem: null },
        ],
      ] as const) {
        const { error } = await visitor.rpc(name, { site_key, ...args });
        expect(error?.code, name).toBe("42501");
      }
    }
    expect(await stored(id)).toEqual([]);
  });

  test("nobody reaches the tables or the daily deletion", async () => {
    for (const client of [visitor, ana, admin, job]) {
      for (const table of ["event_reports", "daily_counts"]) {
        expect((await client.from(table).select("*")).error?.code).toBe("42501");
        expect((await client.from(table).delete().neq("kind", "")).error?.code)
          .toBe("42501");
      }
      expect((await client.rpc("delete_old_reports")).error?.code).toBe("42501");
    }
  });
});
