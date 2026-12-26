import { randomUUID } from "node:crypto";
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
const address = (name: string) => `${name}-${run}@organiser.example.test`;
const ANA = address("ana");
const BOB = address("bob");

const ids: string[] = [];

/** An event sent from an address, by default waiting with a date ahead. */
function sent(
  title: string,
  from: string,
  {
    published = false,
    decision = null as string | null,
    reason = null as string | null,
    starts = ["now() + interval '10 days'"],
  } = {},
) {
  const id = randomUUID();
  ids.push(id);
  const text = (value: string | null) => (value === null ? "null" : `'${value}'`);
  return {
    id,
    statements: [
      `insert into public.events (id, title, category, is_published)
        values ('${id}', '${title}', 'theatre', ${published})`,
      ...starts.map(
        (start) => `insert into public.event_performances (event_id, starts_at)
          values ('${id}', ${start})`,
      ),
      `insert into public.event_submissions
          (event_id, contact_email, fingerprint, decision, decided_at, refusal_reason)
        values ('${id}', '${from}', sha256('${id}'), ${text(decision)},
          ${decision ? "now()" : "null"}, ${text(reason)})`,
    ],
  };
}

const removeAll = () =>
  runSql(
    `delete from public.events where id = any ('{${ids.join(",")}}'::uuid[])`,
    `delete from auth.users where email like '%-${run}@organiser.example.test'`,
  );
afterAll(removeAll);

const myEvents = async (client: SupabaseClient) => client.rpc("my_events");
const titles = async (client: SupabaseClient) => {
  const { data, error } = await myEvents(client);
  expect(error).toBeNull();
  return (data as { title: string }[]).map(({ title }) => title);
};

test("the code comes by email, in Bulgarian, and signs in once", async () => {
  const email = address("mail");
  const visitor = visitorClient();
  expect((await visitor.auth.signInWithOtp({ email })).error).toBeNull();

  const inbox = "http://127.0.0.1:54324/api/v1";
  let found: { ID: string; Subject: string }[] = [];
  await expect
    .poll(async () => {
      const query = encodeURIComponent(`to:${email}`);
      const answer = await fetch(`${inbox}/search?query=${query}`);
      found = ((await answer.json()) as { messages: typeof found }).messages;
      return found.length;
    })
    .toBe(1);
  const message = (await (
    await fetch(`${inbox}/message/${found[0].ID}`)
  ).json()) as { Text: string };
  const code = /\b\d{8}\b/.exec(message.Text)![0];
  expect(found[0].Subject).toBe(`Код за вход: ${code}`);
  expect(message.Text).toContain("Важи 15 минути");

  const { error } = await visitor.auth.verifyOtp({
    email,
    token: code,
    type: "email",
  });
  expect(error).toBeNull();
  expect(await titles(visitor)).toEqual([]);
  const again = await visitorClient().auth.verifyOtp({
    email,
    token: code,
    type: "email",
  });
  expect(again.error).not.toBeNull();
});

describe("my events", () => {
  let ana: SupabaseClient;
  const hidden = sent("Скрито", ANA, { decision: "approved", starts: ["now() + interval '2 days'"] });
  const events = [
    sent("Чака", ANA, { starts: ["now() + interval '9 days'"] }),
    sent("Публикувано", ANA.replace("ana", "Ana"), {
      published: true,
      decision: "approved",
      starts: [
        "now() - interval '3 days'",
        "now() + interval '5 days'",
        "now() + interval '8 days'",
      ],
    }),
    sent("Отказано", ANA, {
      decision: "refused",
      reason: "За възрастни",
      starts: ["now() + interval '7 days'"],
    }),
    sent("Публикувано на ръка", ANA, {
      published: true,
      starts: ["now() + interval '6 days'"],
    }),
    hidden,
    sent("Минало", ANA, {
      published: true,
      decision: "approved",
      starts: ["now() - interval '4 days'"],
    }),
    sent("Чуждо", BOB),
  ];

  beforeAll(async () => {
    await runSql(...events.flatMap(({ statements }) => statements));
    ana = await signInWithCode(ANA);
  });

  test("States, Capitals, Another organiser: only their own, latest date first", async () => {
    const { data } = await myEvents(ana);

    expect(
      (data as Record<string, unknown>[]).map((event) => [
        event.title,
        event.state,
        event.refusal_reason,
      ]),
    ).toEqual([
      ["Чака", "waiting", null],
      ["Публикувано", "published", null],
      ["Отказано", "refused", "За възрастни"],
      ["Публикувано на ръка", "published", null],
      ["Скрито", "hidden", null],
      ["Минало", "over", null],
    ]);
  });

  test("gives the next date, or the last one, and nothing about the sender", async () => {
    const { data } = await myEvents(ana);
    const rows = data as {
      title: string;
      starts_at: string;
      category: string;
    }[];
    const daysAhead = (title: string) =>
      Math.round(
        (Date.parse(rows.find((row) => row.title === title)!.starts_at) -
          Date.now()) /
          86_400_000,
      );

    expect(daysAhead("Публикувано")).toBe(5);
    expect(daysAhead("Минало")).toBe(-4);
    expect(rows[0].category).toBe("theatre");
    expect(Object.keys(rows[0]).sort()).toEqual([
      "category",
      "change_refusal_reason",
      "change_state",
      "event_id",
      "refusal_reason",
      "starts_at",
      "state",
      "title",
    ]);
  });

  test("Another organiser has only the other event", async () => {
    expect(await titles(await signInWithCode(BOB))).toEqual(["Чуждо"]);
  });

  test("Organiser with an account: the tables stay closed", async () => {
    for (const table of ["event_submissions", "event_emails"]) {
      expect((await ana.from(table).select()).error?.code).toBe("42501");
    }
    for (const { id } of [hidden, events[6]]) {
      const { data } = await ana.from("events").select().eq("id", id);
      expect(data).toEqual([]);
    }
  });

  test("a session that was signed out doesn't work any more", async () => {
    const client = await signInWithCode(ANA);
    const { data } = await client.auth.getSession();
    const token = data.session!.access_token;
    await client.auth.signOut({ scope: "local" });

    const { error } = await visitorClient()
      .rpc("my_events")
      .setHeader("Authorization", `Bearer ${token}`);
    expect(error?.code).toBe("42501");
    // The other session goes on.
    expect((await myEvents(ana)).error).toBeNull();
  });
});

describe("who isn't an organiser gets nothing and deletes nothing", () => {
  const victim = address("victim");
  const event = sent("На жертвата", victim);

  /** Anyone can do this for any address that has no account. */
  async function withPassword() {
    const password = randomUUID();
    await visitorClient().auth.signUp({ email: victim, password });
    // The owner of the address signs in later, which confirms it.
    await signInWithCode(victim);
    const client = visitorClient();
    await client.auth.signInWithPassword({ email: victim, password });
    return client;
  }
  /** The same, if the password still opened the account. */
  async function confirmedPassword() {
    const password = randomUUID();
    const job = await jobClient();
    const email = address("password");
    await job.auth.admin.createUser({ email, password, email_confirm: true });
    const client = visitorClient();
    const { error } = await client.auth.signInWithPassword({ email, password });
    expect(error).toBeNull();
    return client;
  }

  beforeAll(() => runSql(...event.statements));

  test.each<[string, () => SupabaseClient | Promise<SupabaseClient>]>([
    ["Visitor", visitorClient],
    ["Collection job", jobClient],
    ["Foreign address with a password", withPassword],
    ["an account opened with a password", confirmedPassword],
  ])("%s", async (_, open) => {
    const client = await open();

    for (const name of ["my_events", "delete_my_account"]) {
      expect((await client.rpc(name)).error?.code, name).toBe("42501");
    }
    const [{ count }] = await selectSql(
      `select count(*)::int from public.event_submissions
        where event_id = '${event.id}'`,
    );
    expect(count).toBe(1);
  });
});

/** How often the sign-in service's own log names an address. */
const logEntries = (email: string) =>
  `(select count(*)::int from auth.audit_log_entries
    where lower(payload::text) like '%${email}%')`;

test("a renewed session still counts as one with a code, and as a visit", async () => {
  const email = address("renewed");
  const client = await signInWithCode(email);
  const setBack = `update auth.sessions set updated_at = now() - interval '2 years'
    where user_id = (select id from auth.users where email = '${email}')`;
  await runSql(setBack);

  expect((await client.auth.refreshSession()).error).toBeNull();

  expect((await myEvents(client)).error).toBeNull();
  expect(
    await selectSql(
      `select s.updated_at > now() - interval '1 hour' as is_recent
        from auth.sessions as s join auth.users as u on u.id = s.user_id
        where u.email = '${email}'`,
    ),
  ).toEqual([{ is_recent: true }]);
});

test("Deleting: the account, the address and what isn't published are gone", async () => {
  const email = address("leaving");
  const waiting = sent("Чака", email);
  const refused = sent("Отказано", email, { decision: "refused" });
  const published = sent("Остава", email.toUpperCase(), {
    published: true,
    decision: "approved",
  });
  const others = sent("Чуждо", BOB);
  await runSql(
    ...[waiting, refused, published, others].flatMap((e) => e.statements),
  );
  const client = await signInWithCode(email);
  const logged = () => selectSql(`select ${logEntries(email)} as count`);
  expect((await logged())[0].count).toBeGreaterThan(0);

  expect((await client.rpc("delete_my_account")).error).toBeNull();

  expect(await logged()).toEqual([{ count: 0 }]);

  const left = await selectSql(
    `select e.id, s.event_id is not null as has_sender
      from public.events as e
      left join public.event_submissions as s on s.event_id = e.id
      where e.id in ('${waiting.id}', '${refused.id}', '${published.id}', '${others.id}')`,
  );
  expect(left).toHaveLength(2);
  expect(left).toEqual(
    expect.arrayContaining([
      { id: published.id, has_sender: false },
      { id: others.id, has_sender: true },
    ]),
  );
  expect(
    await selectSql(`select id from auth.users where email = '${email}'`),
  ).toEqual([]);
  expect((await myEvents(client)).error?.code).toBe("42501");
});

describe("the daily deletion of accounts", () => {
  test("Long unused, Never confirmed: only those go, and events stay", async () => {
    const account = (name: string, values: string) =>
      `insert into auth.users (id, email, email_confirmed_at, created_at, last_sign_in_at)
        values (gen_random_uuid(), '${name}@deletion.example.test', ${values})`;
    const ago = (interval: string) => `now() - interval '${interval}'`;
    const old = ago("30 months");

    const outcome = await runAndUndo(
      "",
      [
        account("unused", `${old}, ${old}, ${ago("25 months")}`),
        account("used", `${old}, ${old}, ${ago("23 months")}`),
        account("visited", `${old}, ${old}, ${ago("25 months")}`),
        `insert into auth.sessions (id, user_id, created_at, updated_at)
          select gen_random_uuid(), id, ${ago("25 months")}, ${ago("1 month")}
          from auth.users where email = 'visited@deletion.example.test'`,
        account("unconfirmed", `null, ${ago("2 days")}, null`),
        account("just-typed", `null, ${ago("2 hours")}, null`),
        ...["2 days", "29 days", "31 days"].map(
          (age) => `insert into auth.audit_log_entries (id, payload, created_at)
            values (gen_random_uuid(), json_build_object(
              'actor_username', 'used@deletion.example.test', 'age', '${age}'),
              ${ago(age)})`,
        ),
        `insert into auth.audit_log_entries (id, payload, created_at)
          values (gen_random_uuid(),
            '{"actor_username": "unconfirmed@deletion.example.test"}', now())`,
        ...sent("Остава", "unused@deletion.example.test").statements,
        "perform public.delete_old_accounts()",
      ],
      `(select jsonb_build_object(
        'left', (select jsonb_agg(split_part(email, '@', 1) order by email)
          from auth.users where email like '%@deletion.example.test'),
        'events', (select count(*) from public.event_submissions
          where contact_email = 'unused@deletion.example.test'),
        'log', (select jsonb_agg(payload ->> 'age' order by created_at desc)
          from auth.audit_log_entries
          where payload ->> 'actor_username' like '%@deletion.example.test')))`,
    );

    expect(outcome).toEqual({
      left: ["just-typed", "used", "visited"],
      events: 1,
      log: ["2 days", "29 days"],
    });
  });

  test("runs every day, and nobody else can start it", async () => {
    expect(
      await selectSql(
        "select schedule, command from cron.job where jobname = 'delete-old-accounts'",
      ),
    ).toEqual([
      { schedule: "40 2 * * *", command: "select public.delete_old_accounts()" },
    ]);
    for (const client of [visitorClient(), await jobClient()]) {
      expect((await client.rpc("delete_old_accounts")).error?.code).toBe(
        "42501",
      );
    }
  });
});
