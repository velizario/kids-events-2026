import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import {
  jobClient,
  runAndUndo,
  runSql,
  selectSql,
  temporaryUser,
  visitorClient,
} from "./database";

// Every title starts like this, so that all records can be found. Everything is
// made up.
const TITLE = "Test event-emails";
const SENDER = "sender@event-emails.example.test";
const removeAll = `delete from public.events where title like '${TITLE}%'`;
const ownEmails = `public.event_emails where event_id in (
  select id from public.events where title like '${TITLE}%')`;

// A run takes everybody's emails. So those of others become due a thousand
// years later while the tests run, and then exactly when they were. A run that
// was interrupted is put right by the next one.
const AWAY = "interval '8760000 hours'";
const setOthersAside = `update public.event_emails
  set next_attempt_at = next_attempt_at + ${AWAY}`;
const putOthersBack = `update public.event_emails
  set next_attempt_at = next_attempt_at - ${AWAY}
  where next_attempt_at > '2900-01-01'`;

const KEY = randomBytes(32).toString("hex");
const WRONG_KEY = randomBytes(32).toString("hex");
const hashOf = (key: string) => createHash("sha256").update(key).digest("hex");
const setKey = `perform public.set_site_key('${hashOf(KEY)}')`;

const migration = readFileSync(
  new URL(
    "../../supabase/migrations/20261224110000_event_emails.sql",
    import.meta.url,
  ),
  "utf8",
);

/** SQL that adds an unpublished event that somebody sent. */
const addition = (id: string, starts = "now() + interval '2 hours'") => [
  `insert into public.events (id, title, category)
    values ('${id}', '${TITLE} show', 'theatre')`,
  `insert into public.event_performances (event_id, starts_at)
    values ('${id}', ${starts})`,
  `insert into public.event_submissions (event_id, contact_email, fingerprint)
    values ('${id}', '${SENDER}', sha256(convert_to('${id}', 'UTF8')))`,
];
const PAST = "now() - interval '1 minute'";
const decision = (id: string, verdict: string, reason = "null") =>
  `perform public.decide_submission_as_admin('${id}', '${verdict}', ${reason})`;

const newIds = (count: number) =>
  Array.from({ length: count }, () => randomUUID());

async function addEvent() {
  const id = randomUUID();
  await runSql(...addition(id));
  return id;
}

type Email = {
  id: string;
  kind: string;
  attempt: number;
  event_id: string;
  event?: Record<string, unknown>;
  title?: string;
  refusal_reason?: string | null;
  to?: string;
};

const visitor = visitorClient();
const user = temporaryUser();
let signedIn: SupabaseClient;
let job: SupabaseClient;

/** Takes the emails that are due, as the site does. */
async function take() {
  const { data, error } = await visitor.rpc("take_due_emails", {
    site_key: KEY,
  });
  expect(error).toBeNull();
  return data as Email[];
}

async function record(
  email_id: string,
  was_sent: boolean | null,
  problem: string | null = null,
) {
  const { error } = await visitor.rpc("record_email_result", {
    site_key: KEY,
    email_id,
    was_sent,
    problem,
  });
  expect(error).toBeNull();
}

/** All that is stored of these tests' emails. */
const stored = () =>
  selectSql(`select * from ${ownEmails} order by created_at, kind`);
const makeDue = () =>
  runSql(`update public.event_emails set next_attempt_at = now()
    where id in (select id from ${ownEmails})`);

// The local site has a key of its own, which has to work again afterwards.
let ownKeyHash: string | undefined;

beforeAll(async () => {
  await runSql(removeAll, putOthersBack, setOthersAside);
  const [row] = await selectSql(
    "select encode(key_hash, 'hex') as hash from public.site_keys",
  );
  ownKeyHash = row?.hash as string | undefined;
  signedIn = await user.signIn();
  job = await jobClient();
});

beforeEach(() => runSql(removeAll, setKey));

afterAll(async () => {
  try {
    await runSql(
      removeAll,
      putOthersBack,
      ownKeyHash
        ? `perform public.set_site_key('${ownKeyHash}')`
        : "delete from public.site_keys",
    );
  } finally {
    await user.remove();
  }
});

describe("an event is sent", () => {
  const submission = {
    title: `${TITLE} sent`,
    category: "theatre",
    description: "A test description",
    venue: "Test hall",
    address: "ul. Testova 1",
    age_min: 4,
    organiser: "Test organiser",
    contact_email: SENDER,
    performances: [
      {
        starts_at: `${new Date(Date.now() + 48 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10)}T09:00:00.000Z`,
      },
    ],
  };
  const submit = async () =>
    (await visitor.rpc("submit_event", { submission })).data as string;

  test("New event: the email holds its details, but not the sender", async () => {
    expect(await submit()).toBe("stored");

    const emails = await take();

    expect(emails).toEqual([
      {
        id: expect.any(String),
        kind: "review",
        attempt: 1,
        event_id: expect.any(String),
        is_change: false,
        event: expect.any(Object),
      },
    ]);
    const { data } = await visitor.rpc("submission_for_review", {
      site_key: KEY,
      wanted_id: emails[0].event_id,
    });
    const { contact_email, ...details } = data as Record<string, unknown>;
    expect(contact_email).toBe(SENDER);
    expect(details.title).toBe(submission.title);
    expect(emails[0].event).toEqual(details);
    expect(JSON.stringify(emails)).not.toContain(SENDER);
  });

  test("Sent twice: there is one email", async () => {
    expect([await submit(), await submit()]).toEqual(["stored", "repeated"]);

    expect(await stored()).toMatchObject([
      { kind: "review", attempts: 0, sent_at: null, last_problem: null },
    ]);
  });
});

describe("an event is decided", () => {
  test.each([
    ["approved", null],
    ["refused", "A test reason"],
    ["refused", null],
  ])("%s, with the reason %s: the sender is told", async (verdict, reason) => {
    const id = await addEvent();

    const { data } = await visitor.rpc("decide_submission", {
      site_key: KEY,
      wanted_id: id,
      verdict,
      reason,
    });

    expect(data).toBe("decided");
    expect(await take()).toEqual([
      {
        id: expect.any(String),
        kind: verdict,
        attempt: 1,
        event_id: id,
        is_change: false,
        title: `${TITLE} show`,
        refusal_reason: reason,
        to: SENDER,
      },
    ]);
  });

  test("Pressed twice: there is one result, of the first decision", async () => {
    const id = await addEvent();

    await runSql(
      decision(id, "refused"),
      decision(id, "refused"),
      decision(id, "approved"),
    );

    expect((await stored()).map(({ kind }) => kind)).toEqual([
      "review",
      "refused",
    ]);
  });

  test("Sender's email already deleted: nothing is left to send", async () => {
    const [refused, approved] = newIds(2);
    // The deletion works on the whole database, so all of it is undone.
    const outcome = await runAndUndo(
      "before integer; taken jsonb;",
      [
        ...addition(refused),
        ...addition(approved),
        decision(refused, "refused"),
        decision(approved, "approved"),
        `before := (select count(*) from ${ownEmails})`,
        `update public.event_performances
          set starts_at = starts_at - interval '31 days'
          where event_id in ('${refused}', '${approved}')`,
        "perform public.delete_old_submissions()",
        `taken := public.take_due_emails('${KEY}')`,
      ],
      `jsonb_build_object('before', before, 'taken', taken,
        'after', (select count(*) from public.event_emails
          where event_id in ('${refused}', '${approved}')),
        'events', (select jsonb_agg(id) from public.events
          where id in ('${refused}', '${approved}')))`,
    );

    expect(outcome).toEqual({
      before: 4,
      taken: [],
      after: 0,
      events: [approved],
    });
  });
});

describe("taking emails", () => {
  test("at most 10 a call, the oldest first", async () => {
    const ids = newIds(12);
    await runSql(
      ...ids.flatMap((id) => addition(id)),
      ...ids.map(
        (id, index) => `update public.event_emails
          set created_at = now() - interval '${index} minutes'
          where event_id = '${id}'`,
      ),
    );
    const oldestFirst = [...ids].reverse();

    const runs = [await take(), await take(), await take()];

    expect(runs.map((run) => run.map(({ event_id }) => event_id))).toEqual([
      oldestFirst.slice(0, 10),
      oldestFirst.slice(10),
      [],
    ]);
  });

  test("a review of a decided or past event is dropped", async () => {
    const [waiting, decided, byHand, over] = newIds(4);
    await runSql(
      ...addition(waiting),
      ...addition(decided),
      decision(decided, "refused"),
      ...addition(byHand),
      `update public.events set is_published = true where id = '${byHand}'`,
      ...addition(over, PAST),
    );

    const taken = await take();

    const expected = [
      { event_id: waiting, kind: "review" },
      { event_id: decided, kind: "refused" },
    ];
    expect(taken).toHaveLength(2);
    expect(taken).toEqual(
      expect.arrayContaining(expected.map((e) => expect.objectContaining(e))),
    );
    expect(await stored()).toHaveLength(2);
  });

  test("dropped emails take no place from one that is due", async () => {
    const id = randomUUID();
    await runSql(
      ...newIds(11).flatMap((past) => addition(past, PAST)),
      `update public.event_emails set created_at = now() - interval '1 hour'
        where id in (select id from ${ownEmails})`,
      ...addition(id),
    );

    expect(await take()).toMatchObject([{ event_id: id }]);
    expect(await stored()).toHaveLength(1);
  });

  test("a result is sent also when the event is over", async () => {
    const id = randomUUID();
    await runSql(...addition(id, PAST), decision(id, "refused"));

    expect(await take()).toMatchObject([{ event_id: id, kind: "refused" }]);
  });

  test("the pauses between tries grow up to a day", async () => {
    const id = randomUUID();
    // now() stands still in a transaction, so the pauses are exact.
    const outcome = await runAndUndo(
      "pauses jsonb := '[]'; attempts jsonb := '[]'; taken jsonb;",
      [
        ...addition(id),
        `for n in 1..8 loop
          taken := public.take_due_emails('${KEY}');
          attempts := attempts || (taken -> 0 -> 'attempt');
          pauses := pauses || (
            select to_jsonb(extract(epoch from m.next_attempt_at - now()) / 60)
            from public.event_emails as m where m.event_id = '${id}');
          update public.event_emails set next_attempt_at = now()
            where event_id = '${id}';
        end loop`,
      ],
      "jsonb_build_object('attempts', attempts, 'pauses', pauses)",
    );

    expect(outcome).toEqual({
      attempts: [1, 2, 3, 4, 5, 6, 7, 8],
      pauses: [5, 15, 60, 240, 720, 1440, 1440, 1440],
    });
  });

  test("an email is due when its pause is over, not a second earlier", async () => {
    const id = randomUUID();
    const dueIn = (interval: string) => `update public.event_emails
      set next_attempt_at = now() + interval '${interval}'
      where event_id = '${id}'`;

    const outcome = await runAndUndo(
      "early jsonb; due jsonb;",
      [
        ...addition(id),
        dueIn("1 second"),
        `early := public.take_due_emails('${KEY}')`,
        dueIn("0 seconds"),
        `due := public.take_due_emails('${KEY}')`,
      ],
      `jsonb_build_object('early', jsonb_array_length(early),
        'due', jsonb_array_length(due))`,
    );

    expect(outcome).toEqual({ early: 0, due: 1 });
  });
});

describe("Two runs at once", () => {
  test("each email is taken by only one of them", async () => {
    const ids = newIds(25);
    await runSql(...ids.flatMap((id) => addition(id)));

    const runs = await Promise.all(Array.from({ length: 5 }, take));

    const taken = runs.flat().map(({ event_id }) => event_id);
    expect(taken.sort()).toEqual([...ids].sort());
    expect((await stored()).map(({ attempts }) => attempts)).toEqual(
      ids.map(() => 1),
    );
  });

  test("a run neither waits for another nor takes its emails", async () => {
    const ids = newIds(12);
    await runSql(...ids.flatMap((id) => addition(id)));
    let isFirstOver = false;
    // Taken, but not yet visible to others.
    const first = runSql(
      `perform public.take_due_emails('${KEY}')`,
      "perform pg_sleep(8)",
    ).then(() => {
      isFirstOver = true;
    });
    await expect
      .poll(
        () =>
          selectSql(`select 1 from pg_stat_activity
            where wait_event = 'PgSleep' and query like '%${KEY}%'`),
        { timeout: 10_000 },
      )
      .toHaveLength(1);

    const second = await take();

    expect(isFirstOver).toBe(false);
    expect(second).toHaveLength(2);
    await first;
    expect((await stored()).map(({ attempts }) => attempts)).toEqual(
      ids.map(() => 1),
    );
  });
});

describe("recording what happened", () => {
  test("a sent email isn't taken again, and stays sent", async () => {
    await addEvent();
    const [{ id }] = await take();
    await record(id, false, "status_500");

    await record(id, true);

    const [sent] = await stored();
    expect(sent).toMatchObject({
      sent_at: expect.any(String),
      last_problem: null,
    });
    await makeDue();
    expect(await take()).toEqual([]);

    // Answers of earlier tries that come late.
    await record(id, false, "timeout");
    await record(id, true);
    expect(await stored()).toEqual([
      { ...sent, next_attempt_at: expect.any(String) },
    ]);
  });

  test("the review that was sent stays after the decision", async () => {
    const id = await addEvent();
    await record((await take())[0].id, true);
    await runSql(decision(id, "refused"));

    expect(await take()).toMatchObject([{ kind: "refused" }]);
    expect(await stored()).toHaveLength(2);
  });

  test("Service comes back: a failed email is taken again later", async () => {
    await addEvent();
    const [{ id }] = await take();
    const [planned] = await stored();

    await record(id, false, "status_429");

    expect(await stored()).toEqual([
      { ...planned, last_problem: "status_429" },
    ]);
    expect(await take()).toEqual([]);
    await makeDue();
    expect(await take()).toMatchObject([{ id, attempt: 2 }]);
  });

  test("a problem is a short code, anything else is unknown", async () => {
    await addEvent();
    const [{ id }] = await take();

    for (const [problem, code] of [
      ["a".repeat(40), "a".repeat(40)],
      ["a".repeat(41), "unknown"],
      ["timeout", "timeout"],
      ["timeout\n", "unknown"],
      ["", "unknown"],
      [SENDER, "unknown"],
      ["Status_500", "unknown"],
      ["status_500", "status_500"],
      [null, "unknown"],
    ]) {
      await record(id, false, problem);
      expect((await stored())[0].last_problem, String(problem)).toBe(code);
    }
  });

  test("without a clear yes, an email isn't sent", async () => {
    await addEvent();
    const [{ id }] = await take();

    await record(id, null, "timeout");

    expect(await stored()).toMatchObject([
      { sent_at: null, last_problem: "timeout" },
    ]);
  });

  test("an unknown email changes nothing", async () => {
    await addEvent();
    const before = await stored();
    expect(before).toHaveLength(1);

    await record(randomUUID(), true);
    await record(randomUUID(), false, "timeout");

    expect(await stored()).toEqual(before);
  });
});

describe("what waits too long", () => {
  /** What the daily check hears if only these events were ever sent. */
  async function waiting(...statements: string[]) {
    const { rows } = (await runAndUndo(
      "rows jsonb;",
      [
        `delete from public.events
          where id in (select event_id from public.event_submissions)`,
        ...statements,
        "set local role service_role",
        `rows := (select jsonb_agg(to_jsonb(w))
          from public.waiting_too_long() as w)`,
        "reset role",
      ],
      "jsonb_build_object('rows', rows)",
    )) as { rows: object[] };
    return rows;
  }
  const emailSince = (id: string, age: string) =>
    `update public.event_emails set created_at = now() - interval '${age}'
      where event_id = '${id}'`;
  const eventSince = (id: string, age: string) =>
    `update public.event_submissions
      set submitted_at = now() - interval '${age}' where event_id = '${id}'`;
  // The site's key is stored before each test.
  const none = { emails_waiting: 0, events_waiting: 0, has_site_key: true };

  test("All sent: nothing waits", async () => {
    expect(await waiting()).toEqual([none]);
  });

  test("an email counts from just after 6 hours", async () => {
    const [atLimit, after] = newIds(2);

    expect(
      await waiting(...addition(atLimit), emailSince(atLimit, "6 hours")),
    ).toEqual([none]);
    expect(
      await waiting(
        ...addition(atLimit),
        emailSince(atLimit, "6 hours"),
        ...addition(after),
        emailSince(after, "6 hours 1 second"),
      ),
    ).toEqual([{ ...none, emails_waiting: 1 }]);
  });

  test("an event counts from just after 6 hours", async () => {
    const [atLimit, after] = newIds(2);

    expect(
      await waiting(...addition(atLimit), eventSince(atLimit, "6 hours")),
    ).toEqual([none]);
    expect(
      await waiting(
        ...addition(atLimit),
        eventSince(atLimit, "6 hours"),
        ...addition(after),
        eventSince(after, "6 hours 1 second"),
      ),
    ).toEqual([{ ...none, events_waiting: 1 }]);
  });

  test("a sent email doesn't wait", async () => {
    const id = randomUUID();

    expect(
      await waiting(
        ...addition(id),
        emailSince(id, "1 day"),
        `update public.event_emails set sent_at = now()
          where event_id = '${id}'`,
      ),
    ).toEqual([none]);
  });

  test("a site with a key counts as one with emails before it sent any", async () => {
    const id = randomUUID();

    expect(await waiting(...addition(id), emailSince(id, "1 day"))).toEqual([
      { emails_waiting: 1, events_waiting: 0, has_site_key: true },
    ]);
  });

  test("a site without a key counts as one without emails after it sent some", async () => {
    const id = randomUUID();

    expect(
      await waiting(
        ...addition(id),
        eventSince(id, "1 day"),
        `update public.event_emails set sent_at = now()
          where event_id = '${id}'`,
        "delete from public.site_keys",
      ),
    ).toEqual([{ emails_waiting: 0, events_waiting: 1, has_site_key: false }]);
  });

  test("decided and past events don't wait, but their results do", async () => {
    const [decided, byHand, over] = newIds(3);

    expect(
      await waiting(
        ...addition(decided),
        decision(decided, "refused"),
        ...addition(byHand),
        `update public.events set is_published = true where id = '${byHand}'`,
        ...addition(over, PAST),
        ...[decided, byHand, over].flatMap((id) => [
          emailSince(id, "1 day"),
          eventSince(id, "1 day"),
        ]),
      ),
    ).toEqual([{ ...none, emails_waiting: 1 }]);
  });
});

describe("Someone else asks", () => {
  const roles = [
    { who: "a visitor", role: "anon", client: () => visitor },
    { who: "a signed-in user", role: "authenticated", client: () => signedIn },
    { who: "the collection job", role: "service_role", client: () => job },
  ];
  const calls = {
    take_due_emails: () => ({}),
    record_email_result: (email_id: string) => ({
      email_id,
      was_sent: true,
      problem: null,
    }),
  };

  test("without the site's key a visitor gets and changes nothing", async () => {
    await addEvent();
    const before = await stored();

    for (const [name, args] of Object.entries(calls)) {
      for (const site_key of [null, "", WRONG_KEY, hashOf(KEY)]) {
        const { data, error } = await visitor.rpc(name, {
          site_key,
          ...args(before[0].id as string),
        });
        expect(data, name).toBeNull();
        expect({ ...error }, name).toMatchObject({
          code: "42501",
          message: "The site's key is missing or wrong",
          details: null,
        });
      }
    }
    expect(before).toHaveLength(1);
    expect(await stored()).toEqual(before);
  });

  test.each(roles.slice(1))(
    "$who can't call the site's functions, even with the key",
    async ({ client }) => {
      await addEvent();
      const before = await stored();

      for (const [name, args] of Object.entries(calls)) {
        const { error } = await client().rpc(name, {
          site_key: KEY,
          ...args(before[0].id as string),
        });
        expect({ ...error }).toMatchObject({
          code: "42501",
          message: `permission denied for function ${name}`,
        });
      }
      expect(await stored()).toEqual(before);
    },
  );

  test.each(roles.slice(0, 2))(
    "$who can't ask how many emails wait",
    async ({ client }) => {
      const { data, error } = await client().rpc("waiting_too_long");

      expect(data).toBeNull();
      expect({ ...error }).toMatchObject({
        code: "42501",
        message: "permission denied for function waiting_too_long",
      });
    },
  );

  test("the daily check gets three values and nothing else", async () => {
    await addEvent();

    const { data, error } = await job.rpc("waiting_too_long");

    expect(error).toBeNull();
    expect(data).toEqual([
      {
        emails_waiting: expect.any(Number),
        events_waiting: expect.any(Number),
        has_site_key: expect.any(Boolean),
      },
    ]);
  });

  test.each(roles)("$who can't reach the table", async ({ client, role }) => {
    const id = await addEvent();
    const before = await stored();
    const table = () => client().from("event_emails");

    const attempts = {
      read: await table().select("id"),
      add: await table().insert({ event_id: id, kind: "approved" }),
      change: await table().update({ attempts: 9 }).eq("event_id", id),
      delete: await table().delete().eq("event_id", id),
    };

    for (const [attempt, { error }] of Object.entries(attempts)) {
      expect(error?.code, attempt).toBe("42501");
    }
    expect(await stored()).toEqual(before);
    // The interface doesn't offer trigger functions, so the right is asked for.
    expect(
      await selectSql(`select
        has_function_privilege('${role}', 'public.add_due_email()', 'execute')
          as trigger,
        has_function_privilege('${role}', 'public.event_is_waiting(uuid)',
          'execute') as helper`),
    ).toEqual([{ trigger: false, helper: false }]);
  });

  test("row-level security is on, without any policy", async () => {
    expect(
      await selectSql(`select relrowsecurity as is_on, (
          select count(*)::int from pg_policy where polrelid = c.oid
        ) as policies
        from pg_class c where oid = 'public.event_emails'::regclass`),
    ).toEqual([{ is_on: true, policies: 0 }]);
  });
});

test("Settings are added: events that wait at the migration get an email", async () => {
  const [waiting, decided, byHand, over] = newIds(4);

  const outcome = await runAndUndo(
    "",
    [
      "drop table public.event_emails",
      "drop function public.add_due_email() cascade",
      "drop function public.take_due_emails(text)",
      "drop function public.record_email_result(text, uuid, boolean, text)",
      "drop function public.waiting_too_long()",
      "drop function public.event_is_waiting(uuid)",
      ...addition(waiting),
      ...addition(decided),
      decision(decided, "refused"),
      ...addition(byHand),
      `update public.events set is_published = true where id = '${byHand}'`,
      ...addition(over, PAST),
      `execute $file$${migration}$file$`,
    ],
    `jsonb_build_object('emails', (
      select jsonb_agg(jsonb_build_array(event_id, kind)) from ${ownEmails}))`,
  );

  expect(outcome).toEqual({ emails: [[waiting, "review"]] });
});
