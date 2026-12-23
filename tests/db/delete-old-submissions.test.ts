import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { runSql, selectSql } from "./database";

// The deletion works on the whole database. So each test adds its events, runs
// it and then fails on purpose, in one transaction: the outcome leaves in the
// error message, and all records are as before, also those of others.

const RUN_DELETION = "perform public.delete_old_submissions()";
const JOB = "delete-old-submissions";

const migration = readFileSync(
  new URL(
    "../../supabase/migrations/20261223160000_delete_old_submissions.sql",
    import.meta.url,
  ),
  "utf8",
);

/** A moment as SQL. It is exact, because now() stands still in a transaction. */
const ago = (interval: string) => `now() - interval '${interval}'`;

type Example = {
  published?: boolean;
  /** When it was sent, or null if nobody sent it. */
  sent: string | null;
  /** Start and end of each performance. */
  dates: [start: string, end: string | null][];
  /** The source and the identity there, for a collected event. */
  source?: [string, string];
};

type Stored = { event: object; dates: object[]; email: string | null };

/** Runs a block's statements, undoes them and returns what `outcome` gave. */
async function runAndUndo(
  declarations: string,
  statements: string[],
  outcome: string,
) {
  try {
    await runSql(`declare ${declarations} begin ${statements.join("; ")};
      raise exception 'OUTCOME:%:OUTCOME', ${outcome}; end`);
  } catch (error) {
    // The CLI may print the message with escaped quotes.
    const found = /OUTCOME:(\{.*?\}):OUTCOME/.exec(
      String(error).replaceAll("\\", ""),
    );
    if (!found) throw error;
    return JSON.parse(found[1]) as unknown;
  }
  throw new Error("The block should have failed and undone everything.");
}

/** What is stored of each example before and after the action. */
async function storedAround<Name extends string>(
  examples: Record<Name, Example>,
  action = RUN_DELETION,
) {
  const ids = `'{${Object.keys(examples).map(() => randomUUID())}}'::uuid[]`;
  const additions = Object.entries<Example>(examples).flatMap(
    ([name, { published = false, sent, dates, source }], index) => {
      const id = `ids[${index + 1}]`;
      const [key, identity, checked] = source
        ? [`'${source[0]}'`, `'${source[1]}'`, "now()"]
        : ["null", "null", "null"];
      return [
        `insert into public.events
          (id, title, category, is_published, source, source_key, checked_at)
          values (${id}, '${name}', 'other', ${published},
            ${key}, ${identity}, ${checked})`,
        ...dates.map(
          ([start, end]) => `insert into public.event_performances
            (event_id, starts_at, ends_at) values (${id}, ${start}, ${end})`,
        ),
        ...(sent
          ? [
              `insert into public.event_submissions
                (event_id, contact_email, submitted_at, fingerprint)
                values (${id}, 'sender@example.test', ${sent},
                  sha256(convert_to(${id}::text, 'UTF8')))`,
            ]
          : []),
      ];
    },
  );
  // Counts each table by itself, so that nothing left behind can hide.
  const stored = `(select jsonb_agg(jsonb_build_object(
      'event', (select to_jsonb(e) from public.events e where e.id = u.id),
      'dates', (select coalesce(jsonb_agg(p order by p.starts_at), '[]')
        from public.event_performances p where p.event_id = u.id),
      'email', (select s.contact_email from public.event_submissions s
        where s.event_id = u.id)
    ) order by u.n) from unnest(ids) with ordinality as u (id, n))`;

  const { before, after, pages } = (await runAndUndo(
    `ids uuid[] := ${ids}; before jsonb; after jsonb; pages jsonb;`,
    [
      ...additions,
      `before := ${stored}`,
      action,
      `after := ${stored}`,
      "set local role anon",
      `pages := (select jsonb_agg(
          exists (select from public.event_details(u.id, now())) order by u.n
        ) from unnest(ids) with ordinality as u (id, n))`,
      "reset role",
    ],
    "jsonb_build_object('before', before, 'after', after, 'pages', pages)",
  )) as { before: Stored[]; after: Stored[]; pages: boolean[] };

  return Object.fromEntries(
    Object.keys(examples).map((name, index) => [
      name,
      {
        before: before[index],
        after: after[index],
        hasPage: pages[index],
      },
    ]),
  ) as Record<Name, { before: Stored; after: Stored; hasPage: boolean }>;
}

const nothing = { event: null, dates: [], email: null };

test("Published event: the email goes, the event and its page stay", async () => {
  const { show } = await storedAround({
    show: {
      published: true,
      sent: ago("60 days"),
      dates: [[ago("31 days 1 hour"), ago("31 days")]],
    },
  });

  expect(show.before.email).toBe("sender@example.test");
  expect(show.after).toEqual({ ...show.before, email: null });
  expect(show.hasPage).toBe(true);
});

test("Event that was never approved: everything goes", async () => {
  const { show } = await storedAround({
    show: {
      sent: ago("60 days"),
      dates: [
        [ago("45 days"), null],
        [ago("31 days 1 hour"), ago("31 days")],
      ],
    },
  });

  expect(show.before.dates).toHaveLength(2);
  expect(show.after).toEqual(nothing);
});

test("Not yet: an event stays whole until its last date is 30 days ago", async () => {
  const stored = await storedAround({
    lastDate29DaysAgo: {
      sent: ago("60 days"),
      dates: [
        [ago("40 days"), null],
        [ago("29 days"), null],
      ],
    },
    published: {
      published: true,
      sent: ago("60 days"),
      dates: [
        [ago("40 days"), null],
        [ago("29 days"), null],
      ],
    },
    stillToCome: {
      sent: ago("60 days"),
      dates: [
        [ago("40 days"), null],
        ["now() + interval '1 day'", null],
      ],
    },
  });

  for (const [name, { before, after }] of Object.entries(stored)) {
    expect(before.email, name).toBe("sender@example.test");
    expect(after, name).toEqual(before);
  }
});

test("the 30 days are counted to the second, from the latest end", async () => {
  const limit = ago("30 days");
  const early = `${limit} - interval '2 hours'`;
  const justAfter = `${limit} + interval '1 second'`;
  const sent = ago("60 days");

  const stored = await storedAround({
    endReached: { sent, dates: [[early, limit]] },
    endNotReached: { sent, dates: [[early, justAfter]] },
    startReached: { sent, dates: [[limit, null]] },
    startNotReached: { sent, dates: [[justAfter, null]] },
    // The performance that starts last isn't the one that ends last.
    earlierStartEndsLater: {
      sent,
      dates: [
        [early, justAfter],
        [`${limit} - interval '1 hour'`, null],
      ],
    },
    publishedReached: { published: true, sent, dates: [[early, limit]] },
    publishedNotReached: { published: true, sent, dates: [[early, justAfter]] },
    // With dates, the time of sending doesn't count.
    sentYesterday: { sent: ago("1 day"), dates: [[early, limit]] },
  });

  const emailsLeft = Object.entries(stored)
    .filter(([, { after }]) => after.email)
    .map(([name]) => name);
  const eventsLeft = Object.entries(stored)
    .filter(([, { after }]) => after.event)
    .map(([name]) => name);
  expect(emailsLeft).toEqual([
    "endNotReached",
    "startNotReached",
    "earlierStartEndsLater",
    "publishedNotReached",
  ]);
  expect(eventsLeft).toEqual([
    "endNotReached",
    "startNotReached",
    "earlierStartEndsLater",
    "publishedReached",
    "publishedNotReached",
  ]);
});

test("without performances, the time of sending counts", async () => {
  const reached = ago("30 days");
  const notReached = `${reached} + interval '1 second'`;

  const stored = await storedAround({
    reached: { sent: reached, dates: [] },
    notReached: { sent: notReached, dates: [] },
    publishedReached: { published: true, sent: reached, dates: [] },
  });

  expect(stored.reached.after).toEqual(nothing);
  expect(stored.notReached.after).toEqual(stored.notReached.before);
  expect(stored.publishedReached.after).toEqual({
    ...stored.publishedReached.before,
    email: null,
  });
});

test("Events that nobody sent: they stay, published or not", async () => {
  const dates: Example["dates"] = [[ago("400 days"), ago("399 days 23 hours")]];
  const collected: Example["source"] = ["test-deletion", "1"];
  const collectedHidden: Example["source"] = ["test-deletion", "2"];

  const stored = await storedAround({
    collected: { published: true, sent: null, dates, source: collected },
    collectedHidden: { sent: null, dates, source: collectedHidden },
    typedIn: { published: true, sent: null, dates },
    typedInHidden: { sent: null, dates },
    typedInWithoutDates: { sent: null, dates: [] },
    // Shows that the deletion has run.
    sent: { sent: ago("400 days"), dates },
  });

  const { sent, ...others } = stored;
  expect(sent.after).toEqual(nothing);
  for (const [name, { before, after }] of Object.entries(others)) {
    expect(before.event, name).not.toBeNull();
    expect(after, name).toEqual(before);
  }
});

test("Rejected event: deleting it deletes the email at once", async () => {
  const { rejected, other } = await storedAround(
    {
      rejected: { sent: ago("1 hour"), dates: [[ago("-7 days"), null]] },
      other: { sent: ago("1 hour"), dates: [[ago("-7 days"), null]] },
    },
    "delete from public.events where id = ids[1]",
  );

  expect(rejected.before.email).toBe("sender@example.test");
  expect(rejected.after).toEqual(nothing);
  expect(other.after).toEqual(other.before);
});

// Asks for the right instead of calling: if a role had it by mistake, the call
// would delete local records.
test.each([
  { who: "a visitor", role: "anon" },
  { who: "a signed-in user", role: "authenticated" },
  { who: "the collection job", role: "service_role" },
])("$who can't run the deletion", async ({ role }) => {
  expect(
    await selectSql(`select has_function_privilege('${role}',
      'public.delete_old_submissions()', 'execute') as allowed`),
  ).toEqual([{ allowed: false }]);
});

const plannedJobs = `select jobname, schedule, command, database, active,
    username = (select proowner::regrole::text from pg_proc
      where oid = 'public.delete_old_submissions()'::regprocedure
    ) as runs_as_owner
  from cron.job
  where jobname = '${JOB}' or command ilike '%delete_old_submissions%'`;
const dailyJob = {
  jobname: JOB,
  schedule: "30 2 * * *",
  command: "select public.delete_old_submissions()",
  database: "postgres",
  active: true,
  runs_as_owner: true,
};

test("the deletion is planned once, for every day at 02:30 UTC", async () => {
  expect(await selectSql(plannedJobs)).toEqual([dailyJob]);
  expect(await selectSql("show cron.timezone")).toEqual([
    { "cron.timezone": "GMT" },
  ]);
});

test("planning it again replaces a job of that name", async () => {
  const outcome = await runAndUndo(
    "",
    [
      `perform cron.schedule('${JOB}', '0 0 1 1 *', 'select 1')`,
      "drop function public.delete_old_submissions()",
      `execute $file$${migration}$file$`,
    ],
    `jsonb_build_object('jobs',
      (select jsonb_agg(job) from (${plannedJobs}) as job))`,
  );

  expect(outcome).toEqual({ jobs: [dailyJob] });
});
