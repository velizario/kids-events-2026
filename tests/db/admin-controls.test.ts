import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { SOURCES } from "../../collector/sources";
import {
  jobClient,
  runAndUndo,
  runSql,
  selectSql,
  signInWithCode,
  visitorClient,
} from "./database";

const run = randomUUID().slice(0, 8);
const address = (name: string) => `${name}-${run}@admin.example.test`;
const ADMIN = address("admin");
const ANA = address("ana");
const SOURCE = `test-admin-${run}`;
const LOCKED = `${SOURCE}-locked`;
const REASON = "Не приемаме събития от този имейл.";

const ids: string[] = [];
let admin: SupabaseClient;
let ana: SupabaseClient;
let adminBefore: unknown;
const visitor = visitorClient();

const quoted = (value: string | null) =>
  value === null ? "null" : `'${value.replaceAll("'", "''")}'`;

/** An event with a date ahead, by default sent by Ana and waiting. */
async function add({
  title = `Тест ${run}`,
  from = ANA as string | null,
  source = null as string | null,
  published = false,
  decision = null as string | null,
  starts = "now() + interval '10 days'",
  // Sending allows 20 in the last hour.
  submitted = "now() - interval '3 hours'",
} = {}) {
  const id = randomUUID();
  ids.push(id);
  await runSql(
    `insert into public.events
        (id, title, category, is_published, source, source_key, checked_at)
      values ('${id}', ${quoted(title)}, 'theatre', ${published},
        ${quoted(source)}, ${source ? quoted(id) : "null"},
        ${source ? "now()" : "null"})`,
    `insert into public.event_performances (event_id, starts_at)
      values ('${id}', ${starts})`,
    ...(from && !source
      ? [
          `insert into public.event_submissions
              (event_id, contact_email, fingerprint, submitted_at, decision, decided_at)
            values ('${id}', '${from}', sha256('${id}'), ${submitted},
              ${quoted(decision)}, ${decision ? "now()" : "null"})`,
        ]
      : []),
  );
  return id;
}

const stateOf = async (id: string) =>
  (
    await selectSql(
      `select e.is_published, s.decision, s.refusal_reason,
          (select coalesce(jsonb_agg(m.kind order by m.kind), '[]')
            from public.event_emails as m where m.event_id = e.id) as emails
        from public.events as e
        left join public.event_submissions as s on s.event_id = e.id
        where e.id = '${id}'`,
    )
  )[0];

async function call(name: string, args: object = {}, client = admin) {
  const { data, error } = await client.rpc(name, args);
  expect(error).toBeNull();
  return data;
}
const show = (id: string, isShown: boolean) =>
  call("admin_show_event", { wanted_id: id, is_shown: isShown });
const block = (id: string, hideEvents = false) =>
  call("admin_block_sender", {
    wanted_id: id,
    hide_events: hideEvents,
    reason: REASON,
  });
const unblock = (email: string) =>
  call("admin_unblock_sender", { blocked_email: email });
const find = async (wanted: string) =>
  (await call("admin_find_events", { wanted })) as {
    event_id: string;
    title: string;
    state: string;
  }[];
const overview = async () =>
  (await call("admin_overview")) as {
    waiting: { event_id: string; title: string; starts_at: string }[];
    sources: Record<string, unknown>[];
    blocked: { email: string; blocked_at: string }[];
  };

const hashOf = (email: string) =>
  createHash("sha256").update(email).digest("hex");
const storeAdmin = (hash: string | null) =>
  runSql(`perform public.set_site_admin(${quoted(hash)})`);
const setAdmin = (email: string | null) =>
  storeAdmin(email && hashOf(email));

beforeAll(async () => {
  [{ admin: adminBefore }] = await selectSql(
    "select (select encode(email_hash, 'hex') from public.site_admins) as admin",
  );
  await setAdmin(ADMIN);
  await runSql(
    `insert into public.collection_sources
        (name, is_enabled, has_permission, last_success_at)
      values ('${SOURCE}', true, true, now()), ('${LOCKED}', false, false, null)`,
  );
  admin = await signInWithCode(ADMIN);
  ana = await signInWithCode(ANA);
});
afterAll(async () => {
  await runSql(
    `delete from public.events where id = any ('{${ids.join(",")}}'::uuid[])`,
    `delete from public.collection_sources where name like 'test-admin-${run}%'`,
    `delete from public.blocked_senders where email like '%@admin.example.test'`,
    `delete from auth.users where email like '%-${run}@admin.example.test'`,
  );
  await storeAdmin(adminBefore as string | null);
});

describe("Asking the database directly", () => {
  const functions: [string, (id: string) => object][] = [
    ["admin_overview", () => ({})],
    ["admin_find_events", () => ({ wanted: "а" })],
    ["admin_event", (id) => ({ wanted_id: id })],
    ["admin_show_event", (id) => ({ wanted_id: id, is_shown: false })],
    [
      "admin_block_sender",
      (id) => ({ wanted_id: id, hide_events: true, reason: REASON }),
    ],
    ["admin_unblock_sender", () => ({ blocked_email: ANA })],
    ["admin_switch_source", () => ({ source: SOURCE, is_on: false })],
  ];

  test("each function refuses everybody else, and nothing changes", async () => {
    const id = await add({ published: true, decision: "approved" });
    const job = await jobClient();
    const password = randomUUID();
    const withPassword = visitorClient();
    const { data } = await admin.auth.getUser();
    await job.auth.admin.updateUserById(data.user!.id, { password });
    const signedIn = await withPassword.auth.signInWithPassword({
      email: ADMIN,
      password,
    });
    expect(signedIn.error).toBeNull();
    // A new password ends the sessions before it.
    admin = await signInWithCode(ADMIN);

    for (const [name, args] of functions) {
      const codeFor = async (client: SupabaseClient) =>
        (await client.rpc(name, args(id))).error?.code;
      expect(await codeFor(visitor), name).toBe("42501");
      expect(await codeFor(job), name).toBe("42501");
      expect(await codeFor(withPassword), name).toBe("42501");
      // The site tells such a person that there is no page.
      expect(await codeFor(ana), name).toBe("KE003");
    }
    expect((await stateOf(id)).is_published).toBe(true);
    expect(
      await selectSql(
        `select is_enabled from public.collection_sources where name = '${SOURCE}'`,
      ),
    ).toEqual([{ is_enabled: true }]);
    await withPassword.auth.signOut({ scope: "local" });
  });

  test("the tables and what the deployment does are closed", async () => {
    for (const client of [visitor, ana, admin, await jobClient()]) {
      for (const table of ["site_admins", "blocked_senders"]) {
        expect((await client.from(table).select()).error?.code).toBe("42501");
      }
      expect(
        (await client.rpc("set_site_admin", { email_hash: hashOf(ANA) })).error?.code,
      ).toBe("42501");
      expect(
        (await client.rpc("delete_old_blocks")).error?.code,
      ).toBe("42501");
    }
  });

  test("Admin, Another organiser: each learns only about themselves", async () => {
    expect(await call("is_admin")).toBe(true);
    expect(await call("is_admin", {}, ana)).toBe(false);
    expect((await visitor.rpc("is_admin")).error?.code).toBe("42501");
  });

  test("only a hash can be stored, and an address by mistake isn't repeated", async () => {
    const failed = await storeAdmin(ANA).catch(String);
    expect(failed).toContain("64 hexadecimal digits");
    expect(await call("is_admin")).toBe(true);
  });

  test("Another admin address: the earlier one opens nothing", async () => {
    for (const other of [address("new"), null]) {
      await setAdmin(other);
      try {
        expect((await admin.rpc("admin_overview")).error?.code).toBe("KE003");
        expect(await call("is_admin")).toBe(false);
      } finally {
        await setAdmin(ADMIN);
      }
    }
  });
});

describe("the overview", () => {
  test("Waiting event: the oldest first, and nothing that is decided or over", async () => {
    const newer = await add({ submitted: "now() - interval '1 hour'" });
    const older = await add({ submitted: "now() - interval '2 hours'" });
    const others = [
      await add({ decision: "refused" }),
      await add({ published: true, decision: "approved" }),
      await add({ starts: "now() - interval '1 day'" }),
    ];

    const waiting = (await overview()).waiting.map(({ event_id }) => event_id);

    expect(waiting.filter((id) => [newer, older, ...others].some((one) => one === id)))
      .toEqual([older, newer]);
  });

  test("sources and blocks are there", async () => {
    const { sources, blocked } = await overview();
    expect(sources.filter(({ name }) => String(name).startsWith(SOURCE)))
      .toEqual([
        {
          name: SOURCE,
          is_enabled: true,
          has_permission: true,
          last_success_at: expect.stringMatching(/^\d{4}-/),
        },
        {
          name: LOCKED,
          is_enabled: false,
          has_permission: false,
          last_success_at: null,
        },
      ]);
    expect(blocked.filter(({ email }) => email.includes(run))).toEqual([]);
  });
});

describe("finding", () => {
  test("Part of a title: every state, without regard to capitals", async () => {
    const word = `ЖаБа-${run}`;
    const title = `Голямата ${word} пее`;
    const wanted = {
      waiting: await add({ title }),
      published: await add({ title, published: true, source: SOURCE }),
      hidden: await add({ title, source: SOURCE }),
      refused: await add({ title, decision: "refused" }),
      over: await add({ title, published: true, starts: "'2020-01-01 10:00Z'" }),
      sourceOff: await add({ title, published: true, source: LOCKED }),
    };

    const found = await find(`  ${word.toLowerCase()} `);

    expect(Object.fromEntries(found.map((e) => [e.state, e.event_id]))).toEqual(
      wanted,
    );
    // Those still to come are first.
    expect(found.at(-1)!.state).toBe("over");
  });

  test("Address of a page: also with something around the ID", async () => {
    const id = await add();
    for (const text of [id, `https://site.example.test/events/${id}?from=x`]) {
      expect((await find(text)).map(({ event_id }) => event_id)).toEqual([id]);
    }
  });

  test("Signs with a meaning are only signs", async () => {
    const id = await add({ title: `100% ${run} смях_и` });
    expect((await find(`100% ${run}`)).map((e) => e.event_id)).toEqual([id]);
    expect((await find(`${run} смях_`)).map((e) => e.event_id)).toEqual([id]);
    expect(await find(`1%${run}`)).toEqual([]);
    expect(await find(`${run} смя_`)).toEqual([]);
    expect(await find("  ")).toEqual([]);
  });

  test("at most 21 come back, so that the page knows there are more", async () => {
    const title = `Много ${run}`;
    await runSql(
      `insert into public.events (title, category, is_published)
        select '${title}', 'other', false from generate_series(1, 25)`,
    );
    try {
      expect(await find(title)).toHaveLength(21);
    } finally {
      await runSql(`delete from public.events where title = '${title}'`);
    }
  });

  test("one event has its details, sender and state", async () => {
    const id = await add({ published: true, decision: "approved" });
    expect(await call("admin_event", { wanted_id: id })).toMatchObject({
      event_id: id,
      state: "published",
      is_published: true,
      source: null,
      contact_email: ANA,
      is_sender_blocked: false,
      performances: [expect.anything()],
    });
    const collected = await add({ source: SOURCE, published: true });
    expect(await call("admin_event", { wanted_id: collected })).toMatchObject({
      source: SOURCE,
      contact_email: null,
      is_sender_blocked: false,
    });
    expect(await call("admin_event", { wanted_id: randomUUID() })).toBeNull();
  });
});

describe("hiding and showing again", () => {
  test("Hiding a collected event: also after the next collection", async () => {
    const id = await add({ source: SOURCE, published: true });
    const visible = async () =>
      (await visitor.rpc("event_details", {
        wanted_id: id,
        as_of: new Date().toISOString(),
      })).data;
    expect(await visible()).toHaveLength(1);

    expect(await show(id, false)).toBe("done");
    // Sent twice.
    expect(await show(id, false)).toBe("done");
    expect(await visible()).toEqual([]);

    const day = (days: number) =>
      new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
    const { error } = await (await jobClient()).rpc("store_collection", {
      collected_source: SOURCE,
      from_day: day(1),
      until_day: day(30),
      accept_fewer: true,
      collected_events: [
        {
          key: id,
          title: `Ново име ${run}`,
          category: "theatre",
          venue: "Зала",
          address: "ул. Примерна 1",
          organiser: "Театър",
          organiser_url: "https://theatre.example.test",
          performances: [`${day(12)}T11:00`],
        },
      ],
    });
    expect(error).toBeNull();
    expect(await visible()).toEqual([]);

    // Showing again, at the same address.
    expect(await show(id, true)).toBe("done");
    expect(await show(id, true)).toBe("done");
    expect(await visible()).toMatchObject([{ title: `Ново име ${run}` }]);
  });

  test("Hiding a sent event: its sender sees it, and no email goes out", async () => {
    const id = await add({ published: true, decision: "approved" });
    const before = await stateOf(id);
    expect(await show(id, false)).toBe("done");
    expect(await stateOf(id)).toEqual({ ...before, is_published: false });
    const { data } = await ana.rpc("my_events");
    expect(
      (data as { event_id: string; state: string }[]).find(
        ({ event_id }) => event_id === id,
      )!.state,
    ).toBe("hidden");
    expect(await show(id, true)).toBe("done");
  });

  test("one that was published by hand doesn't wait again", async () => {
    const id = await add({ published: true });
    expect(await show(id, false)).toBe("done");
    expect(await stateOf(id)).toMatchObject({
      is_published: false,
      decision: "approved",
      emails: ["review"],
    });
    expect(await show(id, true)).toBe("done");
  });

  test("a past event can be shown again too", async () => {
    const id = await add({
      published: true,
      decision: "approved",
      starts: "now() - interval '1 day'",
    });
    const canShow = async () =>
      ((await call("admin_event", { wanted_id: id })) as { can_show: boolean })
        .can_show;
    expect(await canShow()).toBe(false);
    expect(await show(id, false)).toBe("done");
    expect(await canShow()).toBe(true);
    expect(await show(id, true)).toBe("done");
    expect((await stateOf(id)).is_published).toBe(true);
  });

  test("Source is off: it is shown once the source is on", async () => {
    const id = await add({ source: LOCKED });
    expect(await show(id, true)).toBe("source_off");
    expect((await stateOf(id)).is_published).toBe(true);
    // Sent twice.
    expect(await show(id, true)).toBe("source_off");
  });

  test("Waiting or refused: it isn't published", async () => {
    const waiting = await add();
    const refused = await add({ decision: "refused" });
    expect(await show(waiting, true)).toBe("waiting");
    expect(await show(refused, true)).toBe("refused");
    expect((await stateOf(waiting)).is_published).toBe(false);
    expect((await stateOf(refused)).is_published).toBe(false);
    for (const wanted_id of [waiting, refused]) {
      expect(await call("admin_event", { wanted_id })).toMatchObject({
        can_show: false,
      });
    }
    expect(await show(randomUUID(), false)).toBe("not_found");
  });

  test("a sent event whose sender was deleted can still be hidden", async () => {
    const id = await add({ from: null, published: true });
    expect(await show(id, false)).toBe("done");
    expect(await show(id, true)).toBe("done");
  });
});

describe("blocking", () => {
  const submission = (email: string, title = `Нова ${randomUUID()}`) => ({
    title,
    category: "workshop",
    description: "Правим маски.",
    venue: "Работилница",
    address: "ул. Примерна 1",
    area: null,
    age_min: 4,
    age_max: null,
    price_min: null,
    price_max: null,
    organiser: "Клуб",
    organiser_url: null,
    contact_email: email,
    performances: [
      {
        starts_at: new Date(Date.now() + 10 * 86_400_000)
          .toISOString()
          .replace(/\d\d:\d\d\.\d+Z/, "00:00.000Z"),
        ends_at: null,
      },
    ],
  });

  test("Blocking, Blocked sender, Ending a block", async () => {
    const from = address("junk");
    const [one, two] = [await add({ from }), await add({ from: from.toUpperCase() })];
    const over = await add({ from, starts: "now() - interval '1 day'" });
    const visible = await add({ from, published: true, decision: "approved" });
    const other = await add();

    expect(await block(one)).toBe("done");
    // Sent twice.
    expect(await block(one)).toBe("done");

    for (const id of [one, two]) {
      expect(await stateOf(id)).toMatchObject({
        decision: "refused",
        refusal_reason: REASON,
        emails: expect.arrayContaining(["refused"]),
      });
    }
    expect((await stateOf(over)).decision).toBeNull();
    expect((await stateOf(visible)).is_published).toBe(true);
    expect((await stateOf(other)).decision).toBeNull();
    expect(
      (await overview()).blocked.filter(({ email }) => email.includes(run)),
    ).toEqual([{ email: from, blocked_at: expect.any(String) }]);
    expect(await call("admin_event", { wanted_id: visible })).toMatchObject({
      is_sender_blocked: true,
    });

    // Sending again, with other capitals: the usual answer.
    const title = `Пак ${run}`;
    const sent = await visitor.rpc("submit_event", {
      submission: submission(from.toUpperCase(), title),
    });
    expect(sent.data).toBe("stored");
    const [{ id }] = await selectSql(
      `select id from public.events where title = '${title}'`,
    );
    ids.push(String(id));
    expect(await stateOf(String(id))).toEqual({
      is_published: false,
      decision: "refused",
      refusal_reason: REASON,
      // None for the admin.
      emails: ["refused"],
    });

    expect(await unblock(from.toUpperCase())).toBe("done");
    expect(await unblock(from)).toBe("done");
    const after = `После ${run}`;
    const again = await visitor.rpc("submit_event", {
      submission: submission(from, after),
    });
    expect(again.data).toBe("stored");
    const [{ id: next }] = await selectSql(
      `select id from public.events where title = '${after}'`,
    );
    ids.push(String(next));
    expect((await stateOf(String(next))).decision).toBeNull();
    expect((await stateOf(one)).decision).toBe("refused");

    // What the block refused can be sent again as it was.
    const same = await visitor.rpc("submit_event", {
      submission: submission(from.toUpperCase(), title),
    });
    expect(same.data).toBe("stored");
    const both = await selectSql(
      `select e.id, s.decision from public.events as e
        join public.event_submissions as s on s.event_id = e.id
        where e.title = '${title}' order by s.decision nulls last`,
    );
    ids.push(...both.map((row) => String(row.id)));
    expect(both.map(({ decision }) => decision)).toEqual(["refused", null]);
  });

  test("Several from a blocked address: one email a day", async () => {
    const from = address("many");
    await block(await add({ from }));
    const send = async (title: string) => {
      const sent = await visitor.rpc("submit_event", {
        submission: submission(from, title),
      });
      expect(sent.data).toBe("stored");
      const [{ id }] = await selectSql(
        `select id from public.events where title = '${title}'`,
      );
      ids.push(String(id));
      return String(id);
    };
    const first = await send(`Първо ${run}`);
    expect((await stateOf(first)).emails).toEqual(["refused"]);
    const second = await stateOf(await send(`Второ ${run}`));
    expect(second).toMatchObject({ decision: "refused", emails: [] });

    await runSql(
      `update public.event_emails set created_at = now() - interval '25 hours'
        where event_id = '${first}'`,
    );
    const next = await stateOf(await send(`Трето ${run}`));
    expect(next.emails).toEqual(["refused"]);
  });

  test("Event sent just before the block: it is refused too", async () => {
    const from = address("race");
    const known = await add({ from });
    const title = `Едновременно ${run}`;
    // Stored, but for two seconds nobody else can see it.
    const sending = runSql(
      `perform public.submit_event('${JSON.stringify(submission(from, title))}'::jsonb)`,
      "perform pg_sleep(2)",
    );
    await expect
      .poll(
        async () =>
          (
            await selectSql(
              "select count(*)::int as held from pg_locks where locktype = 'advisory' and granted",
            )
          )[0].held,
        { timeout: 10_000, interval: 50 },
      )
      .toBeGreaterThan(0);
    expect(await block(known)).toBe("done");
    await sending;
    const [{ id }] = await selectSql(
      `select id from public.events where title = '${title}'`,
    );
    ids.push(String(id));
    expect((await stateOf(String(id))).decision).toBe("refused");
  });

  test("Hiding too: only the events of this sender", async () => {
    const from = address("hide");
    const mine = await add({ from, published: true, decision: "approved" });
    const byHand = await add({ from, published: true });
    const other = await add({ published: true, decision: "approved" });
    expect(await block(mine, true)).toBe("done");
    expect(await stateOf(mine)).toMatchObject({
      is_published: false,
      decision: "approved",
    });
    expect(await stateOf(byHand)).toMatchObject({
      is_published: false,
      decision: "approved",
    });
    expect((await stateOf(other)).is_published).toBe(true);
  });

  test("Sender no longer known, Own address: nothing changes", async () => {
    const collected = await add({ source: SOURCE, published: true });
    const own = await add({ from: ADMIN });
    expect(await block(collected)).toBe("no_sender");
    expect(await block(randomUUID())).toBe("no_sender");
    expect(await block(own, true)).toBe("own_address");
    expect((await stateOf(own)).decision).toBeNull();
    expect(
      (await overview()).blocked.some(({ email }) => email === ADMIN),
    ).toBe(false);
  });

  test("a reason is needed, and its text isn't in the error", async () => {
    const id = await add({ from: address("reason") });
    for (const reason of ["", "  ", "x".repeat(501)]) {
      const { error } = await admin.rpc("admin_block_sender", {
        wanted_id: id,
        hide_events: false,
        reason,
      });
      expect(error?.code).toBe("22023");
      expect(error?.message).not.toContain("xx");
    }
  });

  test("deleting the account doesn't end the block", async () => {
    const from = address("leaver");
    const id = await add({ from });
    const client = await signInWithCode(from);
    await block(id);
    expect((await client.rpc("delete_my_account")).error).toBeNull();
    expect((await overview()).blocked.map(({ email }) => email)).toContain(from);
  });

  test("Old block: goes after 12 months, a newer one stays", async () => {
    const old = (email: string, age: string) =>
      `insert into public.blocked_senders (email, reason, blocked_at)
        values ('${email}', 'x', now() - interval '${age}')`;
    expect(
      await runAndUndo(
        "",
        [
          "delete from public.blocked_senders",
          old("a@admin.example.test", "12 months"),
          old("b@admin.example.test", "11 months"),
          "perform public.delete_old_blocks()",
        ],
        `jsonb_build_object('left',
          (select jsonb_agg(email) from public.blocked_senders))`,
      ),
    ).toEqual({ left: ["b@admin.example.test"] });
    expect(
      await selectSql(
        `select schedule, active from cron.job where jobname = 'delete-old-blocks'`,
      ),
    ).toEqual([{ schedule: "50 2 * * *", active: true }]);
  });
});

describe("sources", () => {
  const turn = (source: string, isOn: boolean) =>
    call("admin_switch_source", { source, is_on: isOn });
  const isOn = async (name: string) =>
    (await overview()).sources.find((source) => source.name === name)!
      .is_enabled;

  test("Switching off and on again", async () => {
    const id = await add({ source: SOURCE, published: true });
    const seen = async () =>
      (await visitor.from("events").select("id").eq("id", id)).data;
    expect(await turn(SOURCE, false)).toBe("done");
    expect(await isOn(SOURCE)).toBe(false);
    expect(await seen()).toEqual([]);
    expect(await turn(SOURCE, true)).toBe("done");
    expect(await seen()).toEqual([{ id }]);
  });

  test("No permission: stays off", async () => {
    expect(await turn(LOCKED, true)).toBe("no_permission");
    expect(await isOn(LOCKED)).toBe(false);
    expect(await turn(LOCKED, false)).toBe("done");
    expect(await turn("unknown", true)).toBe("not_found");
  });

  test("the permissions are those that the job knows", async () => {
    const { sources } = await overview();
    for (const { name, permittedOn } of SOURCES) {
      expect(
        sources.find((source) => source.name === name)?.has_permission,
        name,
      ).toBe(permittedOn !== null);
    }
  });
});
