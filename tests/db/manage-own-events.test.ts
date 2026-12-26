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
const ANA = `ana-${run}@manage.example.test`;
const BOB = `bob-${run}@manage.example.test`;
const ADMIN = `admin-${run}@manage.example.test`;
const KEY = randomBytes(32).toString("hex");
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

const visitor = visitorClient();
let ana: SupabaseClient;
let bob: SupabaseClient;
let admin: SupabaseClient;
let job: SupabaseClient;
let before: { key: string | null; admin: string | null };
const ids: string[] = [];

beforeAll(async () => {
  [before] = (await selectSql(`select
    (select encode(key_hash, 'hex') from public.site_keys) as key,
    (select encode(email_hash, 'hex') from public.site_admins) as admin`)) as (typeof before)[];
  await runSql(
    `perform public.set_site_key('${sha256(KEY)}')`,
    `perform public.set_site_admin('${sha256(ADMIN)}')`,
  );
  [ana, bob, admin, job] = await Promise.all([
    signInWithCode(ANA),
    signInWithCode(BOB),
    signInWithCode(ADMIN),
    jobClient(),
  ]);
}, 60_000);

afterAll(async () => {
  await runSql(
    // Changes go with their event.
    `delete from public.events where id = any ('{${ids.join(",")}}'::uuid[])`,
    `delete from public.events as e using public.event_submissions as s
      where s.event_id = e.id and s.contact_email like '%-${run}@manage.example.test'`,
    `delete from auth.users where email like '%-${run}@manage.example.test'`,
    ...(before.key ? [`perform public.set_site_key('${before.key}')`] : []),
    ...(before.admin ? [`perform public.set_site_admin('${before.admin}')`] : []),
  );
});

/** An event that Ana sent, by default published and 10 days ahead. */
async function add({
  from = ANA,
  decision = "approved" as string | null,
  published = (decision === "approved") as boolean,
  starts = "now() + interval '10 days'",
  cancelled = false,
  title = `Обява ${run}`,
} = {}) {
  const id = randomUUID();
  ids.push(id);
  await runSql(
    `insert into public.events
        (id, title, category, is_published, description, venue, address,
          organiser, age_min, cancelled_at)
      values ('${id}', '${title}', 'theatre', ${published}, 'Описание', 'Зала',
        'ул. Примерна 1', 'Клуб', 4, ${cancelled ? "now()" : "null"})`,
    `insert into public.event_performances (event_id, starts_at)
      values ('${id}', ${starts})`,
    `insert into public.event_submissions
        (event_id, contact_email, fingerprint, decision, decided_at, submitted_at)
      values ('${id}', '${from}', sha256('${id}'),
        ${decision ? `'${decision}', now()` : "null, null"},
        now() - interval '2 hours')`,
  );
  return id;
}

const inDays = (days: number) => {
  const day = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  return `${day}T09:00:00.000Z`;
};
const details = (changes: object = {}) => ({
  title: `Нова обява ${run}`,
  category: "workshop",
  description: "Ново описание",
  venue: "Друга зала",
  address: "ул. Примерна 2",
  area: null,
  age_min: 5,
  age_max: 9,
  price_min: 7,
  price_max: 7,
  organiser: "Клуб",
  organiser_url: null,
  contact_email: "someone-else@example.test",
  performances: [{ starts_at: inDays(20), ends_at: null }],
  ...changes,
});

async function call(client: SupabaseClient, name: string, input: object) {
  const { data, error } = await client.rpc(name, input);
  expect(error).toBeNull();
  return data;
}
const step = (id: string, wanted: string, client = ana) =>
  call(client, "manage_my_event", { wanted_id: id, step: wanted });
const change = (id: string, submission: object = details(), client = ana) =>
  call(client, "change_my_event", { wanted_id: id, submission });
const decide = (id: string, verdict: string, reason = "") =>
  call(visitor, "decide_submission", {
    site_key: KEY,
    wanted_id: id,
    verdict,
    reason,
  });
const mine = async (id: string, client = ana) =>
  (
    (await call(client, "my_events", {})) as {
      event_id: string;
      state: string;
    }[]
  ).find(({ event_id }) => event_id === id);
const publicDetails = async (id: string) =>
  (
    await call(visitor, "event_details", {
      wanted_id: id,
      as_of: new Date().toISOString(),
    })
  )[0];
const isListed = async (id: string) =>
  (
    (await call(visitor, "upcoming_event_ids", {
      as_of: new Date().toISOString(),
    })) as string[]
  ).includes(id);
const changesOf = async (id: string) =>
  (await selectSql(`select event_id, contact_email, decision
    from public.event_submissions where changes_event = '${id}'
    order by submitted_at`)) as {
    event_id: string;
    contact_email: string;
    decision: string | null;
  }[];

// The first rule that applies: refused, over, cancelled, published, then
// waiting or hidden. A withdrawn event isn't given at all.
test("each event has one state, in the list and on its page", async () => {
  const past = "now() - interval '2 days'";
  const cases = [
    ["waiting", { decision: null }, "waiting"],
    ["published", {}, "published"],
    ["published by hand", { decision: null, published: true }, "published"],
    ["refused", { decision: "refused" }, "refused"],
    ["hidden after approval", { published: false }, "hidden"],
    ["over", { starts: past }, "over"],
    ["cancelled", { cancelled: true }, "cancelled"],
    ["refused and over", { decision: "refused", starts: past }, "refused"],
    ["cancelled and over", { cancelled: true, starts: past }, "over"],
    ["cancelled and hidden", { cancelled: true, published: false }, "hidden"],
    ["waiting and over", { decision: null, starts: past }, "over"],
  ] as const;
  const given = await Promise.all(
    cases.map(async ([name, options]) => {
      const id = await add(options);
      const page = await call(ana, "my_event", { wanted_id: id });
      return [name, (await mine(id))?.state, page?.state];
    }),
  );
  expect(given).toEqual(cases.map(([name, , state]) => [name, state, state]));

  const withdrawn = await add({ decision: null });
  await step(withdrawn, "withdraw");
  expect(await mine(withdrawn)).toBeUndefined();
}, 30_000);

describe("cancelling", () => {
  test("Cancelling, and Taking it back", async () => {
    const id = await add();
    expect(await isListed(id)).toBe(true);
    expect(await step(id, "cancel")).toBe("done");
    expect(await isListed(id)).toBe(false);
    expect(await publicDetails(id)).toMatchObject({ is_cancelled: true });
    expect(await mine(id)).toMatchObject({ state: "cancelled" });
    // A second tap.
    expect(await step(id, "cancel")).toBe("done");

    expect(await step(id, "restore")).toBe("done");
    expect(await isListed(id)).toBe(true);
    expect(await publicDetails(id)).toMatchObject({ is_cancelled: false });
    expect(await mine(id)).toMatchObject({ state: "published" });
  }, 20_000);

  test("Hidden by the admin: it stays hidden, before and after", async () => {
    const id = await add({ published: false });
    expect(await step(id, "cancel")).toBe("not_possible");
    expect(await step(id, "restore")).toBe("not_possible");
    expect(await publicDetails(id)).toBeUndefined();

    const cancelled = await add();
    await step(cancelled, "cancel");
    await call(admin, "admin_show_event", { wanted_id: cancelled, is_shown: false });
    expect(await step(cancelled, "restore")).toBe("not_possible");
    await call(admin, "admin_show_event", { wanted_id: cancelled, is_shown: true });
    expect(await publicDetails(cancelled)).toMatchObject({ is_cancelled: true });
  }, 20_000);

  test("an event that waits, was refused or is over can't be cancelled", async () => {
    for (const id of [
      await add({ decision: null }),
      await add({ decision: "refused" }),
      await add({ starts: "now() - interval '2 days'" }),
    ]) {
      expect(await step(id, "cancel")).toBe("not_possible");
    }
  }, 20_000);

  test("Someone else: refused, and nothing changes", async () => {
    const id = await add();
    for (const wanted of ["cancel", "restore", "withdraw"]) {
      expect(await step(id, wanted, bob)).toBe("not_found");
      expect(await step(id, wanted, admin)).toBe("not_found");
    }
    expect(await change(id, details(), bob)).toBe("not_found");
    expect(await call(bob, "my_event", { wanted_id: id })).toBeNull();
    for (const client of [visitor, job]) {
      for (const [name, input] of [
        ["manage_my_event", { wanted_id: id, step: "cancel" }],
        ["change_my_event", { wanted_id: id, submission: details() }],
        ["my_event", { wanted_id: id }],
      ] as const) {
        expect((await client.rpc(name, input)).error?.code, name).toBe("42501");
      }
    }
    expect(await isListed(id)).toBe(true);
    expect(await changesOf(id)).toEqual([]);
  }, 30_000);

  test("the helpers can't be called from outside", async () => {
    const id = await add({ decision: null });
    for (const [name, input] of [
      ["store_submission", { submission: details(), changed_event: null }],
      ["apply_change", { change_id: id, changed_event: id }],
      ["withdraw_waiting", { wanted_id: id }],
      ["allow_sending_again", { sent_id: id }],
      ["last_change", { wanted_id: id }],
      ["lock_own_event", { wanted_id: id, my_email: ANA }],
      ["is_put_away", { wanted_id: id }],
    ] as const) {
      for (const client of [visitor, ana, job]) {
        expect((await client.rpc(name, input)).error?.code, name).toBe("42501");
      }
    }
  }, 30_000);
});

describe("withdrawing", () => {
  test("Waiting event: it can't be published any more, and isn't shown", async () => {
    const id = await add({ decision: null });
    expect(await step(id, "withdraw")).toBe("done");
    expect(await mine(id)).toBeUndefined();
    expect(await call(ana, "my_event", { wanted_id: id })).toBeNull();
    expect(await decide(id, "approved")).toBe("already_withdrawn");
    expect(
      await call(visitor, "submission_for_review", { site_key: KEY, wanted_id: id }),
    ).toMatchObject({ decision: "withdrawn", is_published: false });
    expect(await publicDetails(id)).toBeUndefined();
    expect(await step(id, "withdraw")).toBe("not_found");
    expect(await call(admin, "admin_event", { wanted_id: id })).toBeNull();
    expect(
      await call(admin, "admin_show_event", { wanted_id: id, is_shown: true }),
    ).not.toBe("done");
    // Nobody is told.
    expect(
      await selectSql(`select kind from public.event_emails where event_id = '${id}'
        and kind <> 'review'`),
    ).toEqual([]);
  }, 20_000);

  test("Sent again, Limit stays", async () => {
    const result = await runAndUndo(
      "first text; repeated text; again text; last text; sent uuid;",
      [
        `delete from public.event_submissions`,
        `delete from public.blocked_senders`,
        `first := public.submit_event('${JSON.stringify(details())}')`,
        `repeated := public.submit_event('${JSON.stringify(details())}')`,
        `select event_id into sent from public.event_submissions`,
        `perform public.withdraw_waiting(sent)`,
        `again := public.submit_event('${JSON.stringify(details())}')`,
        `insert into public.events (id, title, category)
          select ('00000000-0000-4000-8000-0000000000' || n)::uuid, 'x', 'other'
          from generate_series(10, 27) as n`,
        `insert into public.event_submissions (event_id, contact_email, fingerprint)
          select ('00000000-0000-4000-8000-0000000000' || n)::uuid, 'a@b.test',
            sha256(n::text::bytea)
          from generate_series(10, 27) as n`,
        `last := public.submit_event('${JSON.stringify(details({ title: "Друго" }))}')`,
      ],
      "jsonb_build_object('first', first, 'repeated', repeated, 'again', again, 'last', last)",
    );
    expect(result).toEqual({
      first: "stored",
      repeated: "repeated",
      again: "stored",
      last: "too_many",
    });
  });

  test("a published event can't be withdrawn", async () => {
    const id = await add();
    expect(await step(id, "withdraw")).toBe("not_possible");
    const byHand = await add({ decision: null, published: true });
    expect(await step(byHand, "withdraw")).toBe("not_possible");
    expect(await isListed(byHand)).toBe(true);
  }, 20_000);
});

describe("changing", () => {
  test("New time, Approving a change: same address, new details, listed once", async () => {
    const id = await add();
    expect(await change(id)).toBe("stored");
    // The answer got lost.
    expect(await change(id)).toBe("repeated");
    expect(await mine(id)).toMatchObject({
      title: `Обява ${run}`,
      state: "published",
      change_state: "waiting",
    });
    expect(await publicDetails(id)).toMatchObject({ title: `Обява ${run}` });
    const [waiting, ...others] = await changesOf(id);
    expect(others).toEqual([]);
    expect(waiting.contact_email).toBe(ANA);
    expect(await publicDetails(waiting.event_id)).toBeUndefined();

    expect(
      await call(visitor, "submission_for_review", {
        site_key: KEY,
        wanted_id: waiting.event_id,
      }),
    ).toMatchObject({
      title: `Нова обява ${run}`,
      changes: { event_id: id, title: `Обява ${run}`, is_published: true },
    });
    const [review] = (await selectSql(`select kind from public.event_emails
      where event_id = '${waiting.event_id}'`)) as { kind: string }[];
    expect(review.kind).toBe("review");

    expect(await decide(waiting.event_id, "approved")).toBe("decided");
    expect(await publicDetails(id)).toMatchObject({
      event_id: id,
      title: `Нова обява ${run}`,
      category: "workshop",
      description: "Ново описание",
      venue: "Друга зала",
      address: "ул. Примерна 2",
      age_min: 5,
      age_max: 9,
      price_min: 7,
      performances: [{ starts_at: inDays(20).replace(".000", "") }],
    });
    expect(await isListed(id)).toBe(true);
    expect(await isListed(waiting.event_id)).toBe(false);
    expect(await mine(id)).toMatchObject({ change_state: null });
    expect(await mine(waiting.event_id)).toBeUndefined();
    expect(await decide(waiting.event_id, "refused")).toBe("already_approved");
    expect(
      ((await call(admin, "admin_find_events", { wanted: `обява ${run}` })) as {
        event_id: string;
      }[]).map(({ event_id }) => event_id),
    ).not.toContain(waiting.event_id);
  }, 30_000);

  test("Refusing a change: the page stays, and the reason is with the event", async () => {
    const id = await add();
    await change(id);
    const [{ event_id }] = await changesOf(id);
    expect(await decide(event_id, "refused", "Неясно")).toBe("decided");
    expect(await publicDetails(id)).toMatchObject({ title: `Обява ${run}` });
    expect(await mine(id)).toMatchObject({
      state: "published",
      refusal_reason: null,
      change_state: "refused",
      change_refusal_reason: "Неясно",
    });
    // The same one may come again.
    expect(await change(id)).toBe("stored");
    expect(await mine(id)).toMatchObject({ change_state: "waiting" });
  }, 20_000);

  test("Second change: nothing is stored until the first is withdrawn", async () => {
    const id = await add();
    await change(id);
    expect(await change(id, details({ title: "Друго" }))).toBe("change_waits");
    expect(await changesOf(id)).toHaveLength(1);
    expect(await step(id, "withdraw")).toBe("done");
    expect(await mine(id)).toMatchObject({ state: "published", change_state: null });
    expect(await decide((await changesOf(id))[0].event_id, "approved")).toBe(
      "already_withdrawn",
    );
    expect(await change(id, details({ title: "Друго" }))).toBe("stored");
  }, 20_000);

  test("Cancelled meanwhile: the change is withdrawn", async () => {
    const id = await add();
    await change(id);
    await step(id, "cancel");
    expect((await changesOf(id))[0].decision).toBe("withdrawn");
    expect(await change(id, details({ title: "Друго" }))).toBe("not_possible");
  }, 20_000);

  test("Not possible: waiting, refused, hidden, over, a change itself", async () => {
    for (const id of [
      await add({ decision: null }),
      await add({ decision: "refused" }),
      await add({ published: false }),
      await add({ starts: "now() - interval '2 days'" }),
    ]) {
      expect(await change(id)).toBe("not_possible");
    }
    const id = await add();
    await change(id);
    const [{ event_id }] = await changesOf(id);
    expect(await change(event_id)).toBe("not_found");
    expect(await step(event_id, "cancel")).toBe("not_found");
  }, 30_000);

  test("a change is checked like a sent event", async () => {
    const id = await add();
    for (const wrong of [
      details({ title: " " }),
      details({ performances: [] }),
      details({ changes_event: id }),
    ]) {
      const { error } = await ana.rpc("change_my_event", {
        wanted_id: id,
        submission: wrong,
      });
      expect(error?.code).toBe("22023");
    }
    expect(await changesOf(id)).toEqual([]);
  }, 20_000);

  test("Event was hidden meanwhile: new details, still hidden", async () => {
    const id = await add();
    await change(id);
    await call(admin, "admin_show_event", { wanted_id: id, is_shown: false });
    const [{ event_id }] = await changesOf(id);
    expect(await decide(event_id, "approved")).toBe("decided");
    expect(
      await selectSql(`select title, is_published from public.events where id = '${id}'`),
    ).toEqual([{ title: `Нова обява ${run}`, is_published: false }]);
  }, 20_000);

  test("Change published by hand: refused, by the page and in the database", async () => {
    const id = await add();
    await change(id);
    const [{ event_id }] = await changesOf(id);
    const show = { wanted_id: event_id, is_shown: true };
    expect(await call(admin, "admin_show_event", show)).toBe("not_found");
    await expect(
      runSql(`update public.events set is_published = true where id = '${event_id}'`),
    ).rejects.toThrow("change of another event");
    expect(await publicDetails(event_id)).toBeUndefined();
  }, 20_000);

  test("the emails say that it is a change and lead to the event", async () => {
    const id = await add();
    await change(id);
    const [{ event_id }] = await changesOf(id);
    const take = async () =>
      (await runAndUndo(
        "emails jsonb;",
        [
          `delete from public.event_emails where event_id <> '${event_id}'`,
          `update public.event_emails set next_attempt_at = now()`,
          `emails := public.take_due_emails('${KEY}')`,
        ],
        `jsonb_build_object('found', (select jsonb_agg(jsonb_build_object(
          'kind', m -> 'kind', 'event_id', m -> 'event_id',
          'is_change', m -> 'is_change')) from jsonb_array_elements(emails) as m))`,
      ).catch((error: unknown) => {
        throw error;
      })) as { found: unknown };
    expect((await take()).found).toEqual([
      { kind: "review", event_id, is_change: true },
    ]);
    await decide(event_id, "approved");
    expect((await take()).found).toEqual([
      { kind: "approved", event_id: id, is_change: true },
    ]);
  }, 20_000);

  test("30 days after the event, its changes go too, whatever their dates", async () => {
    const id = await add();
    await change(id);
    await decide((await changesOf(id))[0].event_id, "refused", "Неясно");
    await change(id, details({ title: "Друго" }));
    const all = (await changesOf(id)).map(({ event_id }) => event_id);
    expect(all).toHaveLength(2);
    const outcome = await runAndUndo(
      "",
      [
        `update public.event_performances
          set starts_at = now() - interval '31 days' where event_id = '${id}'`,
        "perform public.delete_old_submissions()",
      ],
      `jsonb_build_object(
        'events', (select jsonb_agg(e.id) from public.events as e
          where e.id = '${id}' or e.id = any ('{${all.join(",")}}'::uuid[])),
        'submissions', (select count(*) from public.event_submissions as s
          where s.event_id = '${id}' or s.changes_event = '${id}'))`,
    );
    // The published event keeps its page.
    expect(outcome).toEqual({ events: [id], submissions: 0 });
  }, 20_000);

  test("Event over before the decision: the change can still be withdrawn", async () => {
    const id = await add();
    await change(id);
    await runSql(`update public.event_performances
      set starts_at = now() - interval '1 day' where event_id = '${id}'`);
    expect(await mine(id)).toMatchObject({
      state: "over",
      change_state: "waiting",
    });
    expect(await step(id, "withdraw")).toBe("done");
  }, 20_000);

  test("Event and change both wait: both are withdrawn", async () => {
    // Published and hidden by hand in Supabase, without a decision.
    const id = await add({ decision: null, published: true });
    await change(id);
    await runSql(`update public.events set is_published = false where id = '${id}'`);
    expect(await step(id, "withdraw")).toBe("done");
    expect((await changesOf(id))[0].decision).toBe("withdrawn");
    expect(await mine(id)).toBeUndefined();
  }, 20_000);

  test("with the event, its change goes completely", async () => {
    const id = await add();
    await change(id);
    const [{ event_id }] = await changesOf(id);
    await runSql(`delete from public.events where id = '${id}'`);
    expect(
      await selectSql(`select id from public.events where id = '${event_id}'`),
    ).toEqual([]);
  }, 20_000);

  test("with the account, a waiting change goes and the event stays", async () => {
    const email = `cara-${run}@manage.example.test`;
    const cara = await signInWithCode(email);
    const id = await add({ from: email });
    await change(id, details({ title: "На Кара" }), cara);
    const [{ event_id }] = await changesOf(id);
    await call(cara, "delete_my_account", {});
    expect(
      await selectSql(`select id from public.events where id in ('${id}', '${event_id}')`),
    ).toEqual([{ id }]);
  }, 20_000);
});
