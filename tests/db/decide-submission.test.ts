import { createHash, randomBytes, randomUUID } from "node:crypto";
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
const TITLE = "Test decide-submission";
const SENDER = "sender@decide-submission.example.test";
const removeAll = `delete from public.events where title like '${TITLE}%'`;

const KEY = randomBytes(32).toString("hex");
const WRONG_KEY = randomBytes(32).toString("hex");
const hashOf = (key: string) => createHash("sha256").update(key).digest("hex");
const setKey = (key: string) => `perform public.set_site_key('${hashOf(key)}')`;
const REFUSED = {
  code: "42501",
  message: "The site's key is missing or wrong",
  details: null,
  hint: null,
};

const NO_RIGHT = {
  code: "42501",
  message: expect.stringMatching(/^permission denied for function /),
};

const HOUR = 60 * 60 * 1000;
/** Some time from now, in whole seconds, as the site gets moments. */
const fromNow = (milliseconds: number) =>
  new Date(Date.now() + milliseconds).toISOString().slice(0, 19) + "Z";

type Performance = { starts_at: string; ends_at: string | null };
type Kind = "sent" | "typed in" | "collected";

const upcoming = (): Performance[] => [
  { starts_at: fromNow(2 * HOUR), ends_at: null },
];
const past = (): Performance[] => [
  { starts_at: fromNow(-3 * HOUR), ends_at: fromNow(-HOUR) },
];

/** SQL that adds an unpublished event. */
function addition(
  id: string,
  performances: Performance[],
  kind: Kind = "sent",
) {
  const origin =
    kind === "collected"
      ? `'test-decide-submission', '${id}', now()`
      : "null, null, null";
  return [
    `insert into public.events (
      id, created_at, title, category, area, age_min, age_max, price_min,
      price_max, description, venue, address, organiser, organiser_url,
      source, source_key, checked_at
    ) values (
      '${id}', 'epoch', '${TITLE} show', 'theatre', 'Лозенец', 4, 9, 7.5, 12,
      'A test description', 'Test hall', 'ul. Testova 1', 'Test organiser',
      'https://example.test/show', ${origin}
    )`,
    ...performances.map(
      ({ starts_at, ends_at }) => `insert into public.event_performances
        (event_id, starts_at, ends_at)
        values ('${id}', '${starts_at}', ${ends_at ? `'${ends_at}'` : "null"})`,
    ),
    ...(kind === "sent"
      ? [
          `insert into public.event_submissions
            (event_id, contact_email, submitted_at, fingerprint)
            values ('${id}', '${SENDER}', now() - interval '2 hours',
              sha256(convert_to('${id}', 'UTF8')))`,
        ]
      : []),
  ];
}

async function addEvent(performances = upcoming(), kind?: Kind) {
  const id = randomUUID();
  await runSql(...addition(id, performances, kind));
  return id;
}

const visitor = visitorClient();
const user = temporaryUser();
let signedIn: SupabaseClient;
let job: SupabaseClient;

const review = (
  wanted_id: string,
  site_key: string | null = KEY,
  client = visitor,
) => client.rpc("submission_for_review", { site_key, wanted_id });
const decide = (
  wanted_id: string,
  verdict: string | null,
  reason: string | null = null,
  site_key: string | null = KEY,
  client = visitor,
) =>
  client.rpc("decide_submission", { site_key, wanted_id, verdict, reason });

/** All that is stored of an event. */
const stored = async (id: string) =>
  (
    await selectSql(`select to_jsonb(e) as event, to_jsonb(s) as submission, (
        select jsonb_agg(p order by p.starts_at)
        from public.event_performances p where p.event_id = e.id
      ) as performances
      from public.events e
      left join public.event_submissions s on s.event_id = e.id
      where e.id = '${id}'`)
  )[0] as {
    event: Record<string, unknown>;
    submission: Record<string, unknown> | null;
    performances: object[];
  };

/** The event's page and its cards in the list, as a visitor gets them. */
async function publicly(id: string) {
  const as_of = new Date().toISOString();
  const page = await visitor.rpc("event_details", { wanted_id: id, as_of });
  const cards = await visitor.rpc("upcoming_event_cards", {
    as_of,
    page_size: 100,
    page_offset: 0,
  });
  expect(page.error ?? cards.error).toBeNull();
  return {
    page: (page.data as object[]).length,
    cards: (cards.data as { event_id: string }[]).filter(
      ({ event_id }) => event_id === id,
    ).length,
  };
}

// The local site has a key of its own, which has to work again afterwards.
let ownKeyHash: string | undefined;

beforeAll(async () => {
  await runSql(removeAll);
  const [row] = await selectSql(
    "select encode(key_hash, 'hex') as hash from public.site_keys",
  );
  ownKeyHash = row?.hash as string | undefined;
  signedIn = await user.signIn();
  job = await jobClient();
});

beforeEach(() => runSql(setKey(KEY)));

afterAll(async () => {
  try {
    await runSql(
      removeAll,
      ownKeyHash
        ? `perform public.set_site_key('${ownKeyHash}')`
        : "delete from public.site_keys",
    );
  } finally {
    await user.remove();
  }
});

describe("reading a sent event", () => {
  test("its details, all its dates, its sender and that it waits", async () => {
    const performances = [
      { starts_at: fromNow(-48 * HOUR), ends_at: fromNow(-47 * HOUR) },
      { starts_at: fromNow(72 * HOUR), ends_at: null },
    ];
    const id = await addEvent(performances);
    const before = await stored(id);

    const { data, error } = await review(id);

    expect(error).toBeNull();
    expect(data).toEqual({
      event_id: id,
      title: `${TITLE} show`,
      category: "theatre",
      area: "Лозенец",
      age_min: 4,
      age_max: 9,
      price_min: 7.5,
      price_max: 12,
      description: "A test description",
      venue: "Test hall",
      address: "ul. Testova 1",
      organiser: "Test organiser",
      organiser_url: "https://example.test/show",
      performances,
      last_performance: performances[1],
      checked_at: null,
      unchecked_since: null,
      is_cancelled: false,
      contact_email: SENDER,
      decision: null,
      refusal_reason: null,
      is_over: false,
      is_published: false,
      changes: null,
    });
    expect(await stored(id)).toEqual(before);
  });

  test("hidden after approval: still approved, but not public", async () => {
    const id = await addEvent();
    await decide(id, "approved");
    expect((await review(id)).data).toMatchObject({
      decision: "approved",
      is_published: true,
    });

    await runSql(
      `update public.events set is_published = false where id = '${id}'`,
    );

    expect((await review(id)).data).toMatchObject({
      decision: "approved",
      is_published: false,
    });
  });
});

describe("deciding", () => {
  test("Published: it is public at once", async () => {
    const id = await addEvent();
    const before = await stored(id);
    expect(await publicly(id)).toEqual({ page: 0, cards: 0 });

    const { data, error } = await decide(id, "approved", " \n");

    expect(error).toBeNull();
    expect(data).toBe("decided");
    expect(await publicly(id)).toEqual({ page: 1, cards: 1 });
    expect(await stored(id)).toEqual({
      ...before,
      event: { ...before.event, is_published: true },
      submission: {
        ...before.submission,
        decision: "approved",
        decided_at: expect.any(String),
        refusal_reason: null,
      },
    });
    expect((await review(id)).data).toMatchObject({
      decision: "approved",
      refusal_reason: null,
    });
  });

  test("Refused: it stays unpublished, and the reason is kept", async () => {
    const id = await addEvent();
    const before = await stored(id);

    const { data, error } = await decide(
      id,
      "refused",
      "\u00a0\r\n Първи ред\r\nIt's for adults 🎭 \ufeff",
    );

    expect(error).toBeNull();
    expect(data).toBe("decided");
    expect(await publicly(id)).toEqual({ page: 0, cards: 0 });
    const reason = "Първи ред\nIt's for adults 🎭";
    expect(await stored(id)).toEqual({
      ...before,
      submission: {
        ...before.submission,
        decision: "refused",
        decided_at: expect.any(String),
        refusal_reason: reason,
      },
    });
    expect((await review(id)).data).toMatchObject({
      decision: "refused",
      refusal_reason: reason,
    });
  });

  test.each([
    ["none", null],
    ["an empty one", ""],
    ["a blank one", " \t\r\n\u00a0\u0085\ufeff"],
  ])("refusing with %s as the reason stores no reason", async (_, reason) => {
    const id = await addEvent();

    expect((await decide(id, "refused", reason)).data).toBe("decided");

    expect((await stored(id)).submission).toMatchObject({
      decision: "refused",
      refusal_reason: null,
    });
  });

  test("a reason has at most 500 characters, and isn't repeated", async () => {
    const id = await addEvent();
    const before = await stored(id);

    const { data, error } = await decide(id, "refused", "🎭".repeat(501));

    expect(data).toBeNull();
    expect({ ...error }).toMatchObject({
      code: "22023",
      message: "reason must have at most 500 characters",
      details: null,
      hint: null,
    });
    expect(await stored(id)).toEqual(before);

    const longest = "🎭".repeat(500);
    expect((await decide(id, "refused", ` ${longest} `)).data).toBe("decided");
    expect((await stored(id)).submission?.refusal_reason).toBe(longest);
  });

  test.each([
    ["an unknown verdict", "secret", null, "verdict must be approved or refused"],
    ["no verdict", null, null, "verdict must be approved or refused"],
    [
      "a reason for publishing",
      "approved",
      "secret",
      "reason is only for refusing",
    ],
  ])("%s is refused", async (_, verdict, reason, message) => {
    const id = await addEvent();
    const before = await stored(id);

    const { error } = await decide(id, verdict, reason);

    expect({ ...error }).toMatchObject({
      code: "22023",
      message,
      details: null,
      hint: null,
    });
    expect(await stored(id)).toEqual(before);
  });
});

describe("Pressed twice: the first decision stands", () => {
  test.each([
    ["approved", "approved", "already_approved"],
    ["approved", "refused", "already_approved"],
    ["refused", "refused", "already_refused"],
    ["refused", "approved", "already_refused"],
  ])("%s, then %s", async (first, second, answer) => {
    const id = await addEvent();
    const reason = (verdict: string, text: string) =>
      verdict === "refused" ? text : null;
    await decide(id, first, reason(first, "First reason"));
    const before = await stored(id);
    expect(before.submission?.decision).toBe(first);

    const { data } = await decide(id, second, reason(second, "Second reason"));

    expect(data).toBe(answer);
    expect(await stored(id)).toEqual(before);
  });

  test("ten at once: one wins, and the others hear which", async () => {
    const id = await addEvent();

    const answers = await Promise.all(
      Array.from({ length: 10 }, (_, n) =>
        decide(id, n % 2 ? "approved" : "refused"),
      ),
    );

    const { event, submission } = await stored(id);
    const decision = submission?.decision as string;
    expect(["approved", "refused"]).toContain(decision);
    expect(event.is_published).toBe(decision === "approved");
    expect(answers.map(({ data }) => data as string).sort()).toEqual([
      ...Array<string>(9).fill(`already_${decision}`),
      "decided",
    ]);
  });

  test("a decision waits for one that isn't finished", async () => {
    const id = await addEvent();
    // Stored but not yet visible to others.
    const first = runSql(
      `perform public.decide_submission_as_admin('${id}', 'refused', null)`,
      "perform pg_sleep(5)",
    );
    await expect
      .poll(
        () =>
          selectSql(`select 1 from pg_stat_activity
            where wait_event = 'PgSleep' and query like '%${id}%'`),
        { timeout: 10_000 },
      )
      .toHaveLength(1);

    const [second] = await selectSql(`select public.decide_submission(
      '${KEY}', '${id}', 'approved', null) as answer`);
    await first;

    expect(second).toEqual({ answer: "already_refused" });
    expect(await stored(id)).toMatchObject({
      event: { is_published: false },
      submission: { decision: "refused" },
    });
  });

  test("published by the administrator by hand counts as approved", async () => {
    const id = await addEvent();
    await runSql(
      `update public.events set is_published = true where id = '${id}'`,
    );
    const before = await stored(id);

    expect((await review(id)).data).toMatchObject({ decision: "approved" });
    expect((await decide(id, "refused")).data).toBe("already_approved");
    expect((await decide(id, "approved")).data).toBe("already_approved");
    expect(await stored(id)).toEqual(before);
  });
});

describe("Event is over", () => {
  test.each<[string, () => Performance[]]>([
    ["all its dates have ended", past],
    [
      "a date without an end has started",
      () => [{ starts_at: fromNow(-60_000), ends_at: null }],
    ],
    ["it has no dates", () => []],
  ])("%s: only refusing is possible", async (_, performances) => {
    const id = await addEvent(performances());
    const before = await stored(id);
    expect((await review(id)).data).toMatchObject({ is_over: true });

    expect((await decide(id, "approved")).data).toBe("over");
    expect(await stored(id)).toEqual(before);

    expect((await decide(id, "refused")).data).toBe("decided");
    expect((await stored(id)).submission?.decision).toBe("refused");
    expect((await decide(id, "approved")).data).toBe("already_refused");
  });

  test("not yet, while its last date goes on", async () => {
    const id = await addEvent([
      ...past(),
      { starts_at: fromNow(-HOUR / 2), ends_at: fromNow(HOUR) },
    ]);

    expect((await review(id)).data).toMatchObject({ is_over: false });
    expect((await decide(id, "approved")).data).toBe("decided");
  });
});

test("Deleted event: nothing is found", async () => {
  const id = await addEvent();
  await runSql(`delete from public.events where id = '${id}'`);

  expect(await review(id)).toMatchObject({ data: null, error: null });
  expect(await decide(id, "approved")).toMatchObject({
    data: "not_found",
    error: null,
  });
});

test.each<Kind>(["collected", "typed in"])(
  "Site's key goes beyond its task: an event that was %s",
  async (kind) => {
    const id = await addEvent(upcoming(), kind);
    const before = await stored(id);

    expect(await review(id)).toMatchObject({ data: null, error: null });
    expect((await decide(id, "approved")).data).toBe("not_found");
    expect((await decide(id, "refused")).data).toBe("not_found");

    expect(before.event.is_published).toBe(false);
    expect(await stored(id)).toEqual(before);
  },
);

describe("Past the page", () => {
  const calls = {
    submission_for_review: (id: string, key: string | null, client = visitor) =>
      review(id, key, client),
    decide_submission: (id: string, key: string | null, client = visitor) =>
      decide(id, "approved", null, key, client),
  };
  const keys: [string, string | null][] = [
    ["no key", null],
    ["an empty key", ""],
    ["a wrong key", WRONG_KEY],
    // What the database holds must not open anything.
    ["the key's hash", hashOf(KEY)],
  ];

  test.each([
    { who: "a visitor", client: () => visitor, error: REFUSED },
    // They may not even call the functions, whatever the key.
    { who: "a signed-in user", client: () => signedIn, error: NO_RIGHT },
    { who: "the collection job", client: () => job, error: NO_RIGHT },
  ])("$who without the site's key gets nothing", async (role) => {
    const id = await addEvent();
    const before = await stored(id);
    const tried =
      role.who === "a visitor"
        ? keys
        : [...keys, ["the right key", KEY] as [string, string]];

    for (const [name, call] of Object.entries(calls)) {
      for (const [what, key] of tried) {
        const { data, error } = await call(id, key, role.client());
        expect(data, `${name} with ${what}`).toBeNull();
        expect({ ...error }, `${name} with ${what}`).toMatchObject(role.error);
      }
      const { data, error } = await role.client().rpc(name, { wanted_id: id });
      expect(data, `${name} without the argument`).toBeNull();
      expect(error, `${name} without the argument`).not.toBeNull();
    }
    expect(await stored(id)).toEqual(before);
  });

  test("a wrong key is refused before anything else is looked at", async () => {
    const answers = [
      await review(randomUUID(), WRONG_KEY),
      await decide(randomUUID(), "approved", null, WRONG_KEY),
      await decide(randomUUID(), "secret", "x".repeat(501), WRONG_KEY),
    ];

    for (const { error } of answers) {
      expect({ ...error }).toMatchObject(REFUSED);
    }
  });

  test("while no key is stored, no key works", async () => {
    const id = await addEvent();
    const before = await stored(id);
    await runSql("delete from public.site_keys");

    for (const key of [null, "", KEY]) {
      for (const [name, call] of Object.entries(calls)) {
        const { error } = await call(id, key);
        expect({ ...error }, `${name} with ${key}`).toMatchObject(REFUSED);
      }
    }
    expect(await stored(id)).toEqual(before);
  });

  test.each([
    { who: "a visitor", client: () => visitor },
    { who: "a signed-in user", client: () => signedIn },
    { who: "the collection job", client: () => job },
  ])("$who can't use what is the administrator's", async ({ client }) => {
    const id = await addEvent();
    const before = await stored(id);
    const key = () => client().from("site_keys");
    const key_hash = `\\x${hashOf(WRONG_KEY)}`;

    const calls = {
      decide_submission_as_admin: {
        wanted_id: id,
        verdict: "approved",
        reason: null,
      },
      set_site_key: { key_hash: hashOf(WRONG_KEY) },
      check_site_key: { site_key: KEY },
      event_is_over: { wanted_id: id },
    };
    const attempts = {
      readKey: await key().select("key_hash"),
      addKey: await key().insert({ key_hash }),
      changeKey: await key().update({ key_hash }).eq("is_only", true),
      deleteKey: await key().delete().eq("is_only", true),
    };

    // The whole message: with a right to the function, the tables would still
    // refuse with the same code.
    for (const [name, args] of Object.entries(calls)) {
      const { error } = await client().rpc(name, args);
      expect({ ...error }).toMatchObject({
        code: "42501",
        message: `permission denied for function ${name}`,
      });
    }
    for (const [attempt, { error }] of Object.entries(attempts)) {
      expect(error?.code, attempt).toBe("42501");
    }
    expect(await stored(id)).toEqual(before);
    expect((await review(id)).error).toBeNull();
  });

  test("row-level security is on for the key, without any policy", async () => {
    expect(
      await selectSql(`select relrowsecurity as is_on, (
          select count(*)::int from pg_policy where polrelid = c.oid
        ) as policies
        from pg_class c where oid = 'public.site_keys'::regclass`),
    ).toEqual([{ is_on: true, policies: 0 }]);
  });
});

describe("the administrator", () => {
  test("decides without the key, by the same rules", async () => {
    const id = await addEvent();
    const decideByHand = async (verdict: string) =>
      (
        await selectSql(`select public.decide_submission_as_admin(
          '${id}', '${verdict}', null) as answer`)
      )[0].answer;

    expect(await decideByHand("approved")).toBe("decided");
    expect(await decideByHand("refused")).toBe("already_approved");
    expect(await stored(id)).toMatchObject({
      event: { is_published: true },
      submission: { decision: "approved" },
    });
  });

  test("replaces the key: the old one stops working", async () => {
    const id = await addEvent();
    const newKey = randomBytes(32).toString("hex");

    await runSql(setKey(newKey));

    expect((await review(id)).error?.code).toBe("42501");
    expect((await review(id, newKey)).data).toMatchObject({ event_id: id });
    expect(
      await selectSql("select count(*)::int as keys from public.site_keys"),
    ).toEqual([{ keys: 1 }]);
  });

  test("can't store a second key beside the first", async () => {
    for (const isOnly of ["true", "false", "null"]) {
      await expect(
        runSql(`insert into public.site_keys (is_only, key_hash)
          values (${isOnly}, sha256('second'))`),
        isOnly,
      ).rejects.toThrow(/site_keys/);
    }
  });

  test.each([
    ["null", "null"],
    ["the key itself", `'secret-key-of-the-site-0123456789'`],
    ["63 digits", `'${"a".repeat(63)}'`],
    ["65 digits", `'${"a".repeat(65)}'`],
    ["a line break after it", `E'${"a".repeat(64)}\\n'`],
  ])("can't store %s as the hash", async (_, hash) => {
    const id = await addEvent();

    // Caught here, so that only the message comes back and not where it arose.
    const outcome = await runAndUndo(
      "message text;",
      [
        `begin perform public.set_site_key(${hash});
          exception when sqlstate '22023' then message := sqlerrm; end`,
      ],
      "jsonb_build_object('message', message)",
    );

    expect(outcome).toEqual({
      message: "key_hash must be 64 hexadecimal digits",
    });
    expect((await review(id)).error).toBeNull();
  });
});

test("the daily deletion still removes everything", async () => {
  const [refused, approved] = [randomUUID(), randomUUID()];
  const ids = `('${refused}', '${approved}')`;
  const decideAs = (id: string, verdict: string, reason: string) =>
    `perform public.decide_submission_as_admin('${id}', '${verdict}', ${reason})`;

  // It works on the whole database, so all of it is undone.
  const outcome = await runAndUndo(
    "decided integer;",
    [
      ...addition(refused, upcoming()),
      ...addition(approved, upcoming()),
      decideAs(refused, "refused", "'A reason'"),
      decideAs(approved, "approved", "null"),
      `decided := (select count(decision) from public.event_submissions
        where event_id in ${ids})`,
      `update public.event_performances
        set starts_at = starts_at - interval '31 days' where event_id in ${ids}`,
      "perform public.delete_old_submissions()",
    ],
    `jsonb_build_object(
      'decided', decided,
      'submissions', (select count(*) from public.event_submissions
        where event_id in ${ids}),
      'events', (select jsonb_agg(id) from public.events where id in ${ids}),
      'dates_of_refused', (select count(*) from public.event_performances
        where event_id = '${refused}')
    )`,
  );

  // A published event keeps its page.
  expect(outcome).toEqual({
    decided: 2,
    submissions: 0,
    events: [approved],
    dates_of_refused: 0,
  });
});
