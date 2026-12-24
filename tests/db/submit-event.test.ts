import type { SupabaseClient } from "@supabase/supabase-js";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import { sofiaDay } from "../../app/domain/event-details";
import { AREA_NAMES, CATEGORIES } from "../../app/domain/event-filters";
import {
  EMPTY_FORM,
  parseSubmission,
  type SubmissionForm,
} from "../../app/domain/submission";
import {
  jobClient,
  runSql,
  selectSql,
  temporaryUser,
  visitorClient,
} from "./database";

// Every title starts like this and every email ends like this, so that all
// records of these tests can be found. Everything is made up.
const TITLE = "Test submit-event";
const EMAIL_END = "@submit-event.example.test";

const removeSent = `delete from public.events
  where title like '${TITLE}%' or id in (
    select event_id from public.event_submissions
    where contact_email like '%${EMAIL_END}'
  )`;

// The limit counts everybody's events. So those that others sent are moved a
// thousand years back while the tests run, and then to exactly where they were.
// A run that was interrupted is put right by the next one.
const AWAY = "interval '8760000 hours'";
const setOthersAside = `update public.event_submissions
  set submitted_at = submitted_at - ${AWAY}`;
const putOthersBack = `update public.event_submissions
  set submitted_at = submitted_at + ${AWAY} where submitted_at < '1900-01-01'`;

const DAY = 24 * 60 * 60 * 1000;
/** A day from today, at a time in UTC. 09:00 is before noon in Sofia. */
const inDays = (days: number, time = "09:00") =>
  `${new Date(Date.now() + days * DAY).toISOString().slice(0, 10)}T${time}:00.000Z`;
/** Some time from now, in whole minutes. */
const fromNow = (milliseconds: number) =>
  new Date(Date.now() + milliseconds).toISOString().slice(0, 16) + ":00.000Z";

const required = {
  title: `${TITLE} show`,
  category: "theatre",
  description: "A test description",
  venue: "Test hall",
  address: "ul. Testova 1",
  age_min: 4,
  organiser: "Test organiser",
  contact_email: `sender${EMAIL_END}`,
  performances: [{ starts_at: inDays(30), ends_at: null }] as unknown,
};
const optional = {
  area: "Лозенец",
  age_max: 9,
  price_min: 7.5,
  price_max: 12,
  organiser_url: "https://example.test/show",
};
const complete = { ...required, ...optional };
const titled = (n: number | string) => ({
  ...required,
  title: `${TITLE} ${n}`,
});

const visitor = visitorClient();
const submit = (submission: unknown, client: SupabaseClient = visitor) =>
  client.rpc("submit_event", { submission });

// The CLI gives a numeric as text, so the prices are read as numbers.
const storedEvents = () =>
  selectSql(`
    select e.*, e.price_min::float8 as price_min,
      e.price_max::float8 as price_max, s.contact_email, (
      select json_agg(json_build_object(
        'starts_at', to_char(p.starts_at at time zone 'UTC',
          'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'ends_at', to_char(p.ends_at at time zone 'UTC',
          'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      ) order by p.starts_at)
      from public.event_performances p where p.event_id = e.id
    ) as performances
    from public.events e
    left join public.event_submissions s on s.event_id = e.id
    where e.title like '${TITLE}%' or s.contact_email like '%${EMAIL_END}'
    order by e.title
  `);

const asSql = (submission: unknown) =>
  `'${JSON.stringify(submission).replaceAll("'", "''")}'::jsonb`;

const user = temporaryUser();
let signedIn: SupabaseClient;
let job: SupabaseClient;

beforeAll(async () => {
  await runSql(removeSent, putOthersBack, setOthersAside);
  signedIn = await user.signIn();
  job = await jobClient();
});

afterAll(async () => {
  try {
    await runSql(removeSent, putOthersBack);
  } finally {
    await user.remove();
  }
});

describe("storing", () => {
  beforeEach(() => runSql(removeSent));

  test("only what is required: the rest is stored as not known", async () => {
    const { data, error } = await submit(required);

    expect(error).toBeNull();
    expect(data).toBe("stored");
    expect(await storedEvents()).toEqual([
      {
        ...required,
        id: expect.any(String),
        created_at: expect.any(String),
        is_published: false,
        source: null,
        source_key: null,
        checked_at: null,
        cancelled_at: null,
        area: null,
        age_max: null,
        price_min: null,
        price_max: null,
        organiser_url: null,
      },
    ]);
  });

  test("a visitor can't tell from a published event when it was sent", async () => {
    const before = Date.now();
    expect((await submit(required)).data).toBe("stored");
    await runSql(`update public.events set is_published = true
      where title = '${required.title}'`);

    const { data, error } = await visitor
      .from("events")
      .select("*, event_performances(*)")
      .eq("title", required.title)
      .single();

    expect(error).toBeNull();
    expect(data).toMatchObject({ title: required.title, is_published: true });
    // Whatever column it is in: no moment within an hour of the sending.
    const nearSending = Object.entries(data).filter(
      ([, value]) =>
        typeof value === "string" &&
        /^\d{4}-\d\d-\d\dT/.test(value) &&
        Math.abs(Date.parse(value) - before) < 60 * 60 * 1000,
    );
    expect(nearSending).toEqual([]);
  });

  test("everything, with several dates and their ends", async () => {
    const performances = [
      { starts_at: inDays(30), ends_at: inDays(30, "10:30") },
      { starts_at: inDays(31), ends_at: null },
      { starts_at: inDays(32), ends_at: inDays(32, "11:00") },
    ];

    const { data } = await submit({ ...complete, performances });

    expect(data).toBe("stored");
    expect(await storedEvents()).toMatchObject([{ ...complete, performances }]);
  });

  test("ten dates, from the next minutes to almost a year ahead", async () => {
    const performances = [
      fromNow(5 * 60 * 1000),
      ...[2, 3, 4, 5, 6, 7, 8, 9].map((days) => inDays(days)),
      inDays(364),
    ].map((starts_at) => ({ starts_at, ends_at: null }));

    const { data } = await submit({ ...required, performances });

    expect(data).toBe("stored");
    expect(await storedEvents()).toMatchObject([{ performances }]);
  });

  test("details at the edge of the rules", async () => {
    const free = { price_min: 0, price_max: 0, age_min: 0, age_max: 0 };
    const dearest = {
      price_min: 999999.99,
      price_max: 999999.99,
      age_min: 12,
      age_max: 12,
    };

    const answers = [
      await submit({ ...titled(1), ...free }),
      await submit({ ...titled(2), ...dearest }),
    ];

    expect(answers.map(({ data }) => data)).toEqual(["stored", "stored"]);
    expect(await storedEvents()).toMatchObject([free, dearest]);
  });

  test("the longest texts, counted in characters", async () => {
    // One character that JavaScript counts as two and UTF-8 as four.
    const fill = (start: string, length: number, end = "") =>
      start + "🎭".repeat(length - start.length - end.length) + end;
    const longest = {
      title: fill(TITLE, 120),
      description: fill("", 2000),
      venue: fill("", 120),
      address: fill("", 200),
      organiser: fill("", 120),
      organiser_url: fill("https://example.test/", 500),
      contact_email: fill("", 254, EMAIL_END),
    };

    const { data, error } = await submit({ ...required, ...longest });

    expect(error).toBeNull();
    expect(data).toBe("stored");
    expect(await storedEvents()).toMatchObject([longest]);
  });

  test("texts without the space around them, and lines ended in one way", async () => {
    // The spaces that JavaScript's trim() removes, also the unusual ones.
    const space = "\r\n\t\u00a0\u2003\u3000\ufeff ";
    const lines = (end: string) => `a${end}`.repeat(999) + "bc";

    const { data } = await submit({
      ...required,
      title: `${space}${required.title}${space}`,
      description: `${space}${lines("\r\n")}${space}`,
    });

    expect(data).toBe("stored");
    expect(await storedEvents()).toMatchObject([
      { title: required.title, description: lines("\n") },
    ]);
  });

  test("a sent event is not public, and a visitor can't change it", async () => {
    await submit(complete);
    const before = await storedEvents();
    const id = before[0].id as string;
    const events = () => visitor.from("events");
    const performances = () => visitor.from("event_performances");

    const seen = {
      event: await events().select("id").eq("id", id),
      performances: await performances().select("id").eq("event_id", id),
      page: await visitor.rpc("event_details", {
        wanted_id: id,
        as_of: new Date().toISOString(),
      }),
    };
    const attempts = {
      publish: await events().update({ is_published: true }).eq("id", id),
      change: await events().update({ title: `${TITLE} new` }).eq("id", id),
      delete: await events().delete().eq("id", id),
      addDate: await performances().insert({
        event_id: id,
        starts_at: inDays(40),
      }),
      changeDate: await performances()
        .update({ starts_at: inDays(40) })
        .eq("event_id", id),
      deleteDate: await performances().delete().eq("event_id", id),
    };

    for (const [what, answer] of Object.entries(seen)) {
      expect(answer, what).toMatchObject({ error: null, data: [] });
    }
    for (const [attempt, { error }] of Object.entries(attempts)) {
      expect(error?.code, attempt).toBe("42501");
    }
    expect(before).toMatchObject([{ is_published: false }]);
    expect(await storedEvents()).toEqual(before);
  });

  test("deleting the event deletes who sent it", async () => {
    await submit(required);

    await runSql(`delete from public.events where title = '${required.title}'`);

    expect(
      await selectSql(`select event_id from public.event_submissions
        where contact_email like '%${EMAIL_END}'`),
    ).toEqual([]);
  });
});

describe("what the form accepts is stored", () => {
  beforeEach(() => runSql(removeSent));

  const day = (days: number) =>
    sofiaDay(new Date(Date.now() + days * DAY).toISOString());
  const minimal: SubmissionForm = {
    ...EMPTY_FORM,
    title: `${TITLE} form`,
    category: "workshop",
    description: "Първи ред\r\nВтори ред 🎭",
    venue: "Работилница Пример",
    address: "ул. Примерна 1",
    ageMin: "0",
    organiser: "Клуб Пример",
    contactEmail: `form${EMAIL_END}`,
    dates: [{ day: day(30), start: "11:00", end: "" }],
  };
  const minimalStored = {
    title: `${TITLE} form`,
    category: "workshop",
    description: "Първи ред\nВтори ред 🎭",
    venue: "Работилница Пример",
    address: "ул. Примерна 1",
    area: null,
    age_min: 0,
    age_max: null,
    price_min: null,
    price_max: null,
    organiser: "Клуб Пример",
    organiser_url: null,
    contact_email: `form${EMAIL_END}`,
    is_published: false,
  };

  test.each([
    {
      what: "a minimal form",
      form: minimal,
      stored: minimalStored,
      times: [[`${day(30)} 11:00:00`, null]],
    },
    {
      what: "a full form",
      form: {
        ...minimal,
        area: "krasna-polyana",
        ageMax: "12",
        priceMin: "7,5",
        priceMax: "12.99",
        organiserUrl: "https://example.test/маски?a=1&b=2",
        dates: [
          { day: day(200), start: "10:30", end: "" },
          { day: "", start: "", end: "" },
          { day: day(30), start: "11:00", end: "12:15" },
        ],
      },
      stored: {
        ...minimalStored,
        area: "Красна поляна",
        age_max: 12,
        price_min: 7.5,
        price_max: 12.99,
        organiser_url: "https://example.test/маски?a=1&b=2",
      },
      times: [
        [`${day(30)} 11:00:00`, `${day(30)} 12:15:00`],
        [`${day(200)} 10:30:00`, null],
      ],
    },
  ])("$what", async ({ form, stored, times }) => {
    const { data, error } = await submit(
      parseSubmission(form, new Date()).submission,
    );

    expect(error).toBeNull();
    expect(data).toBe("stored");
    const events = await storedEvents();
    expect(events).toMatchObject([stored]);
    const inSofia = (moment: string | null) =>
      moment &&
      new Date(moment).toLocaleString("sv-SE", { timeZone: "Europe/Sofia" });
    const performances = events[0].performances as {
      starts_at: string;
      ends_at: string | null;
    }[];
    expect(
      performances.map((p) => [inSofia(p.starts_at), inSofia(p.ends_at)]),
    ).toEqual(times);
  });
});

describe("sending again", () => {
  beforeEach(() => runSql(removeSent));

  test("the same details are stored once, also when sent at once", async () => {
    const answers = await Promise.all([1, 2, 3].map(() => submit(complete)));

    expect(answers.map(({ data }) => data).sort()).toEqual([
      "repeated",
      "repeated",
      "stored",
    ]);
    expect(await storedEvents()).toHaveLength(1);
  });

  test("the same details written in another way are a repeat", async () => {
    const dates = [
      { starts_at: inDays(30), ends_at: null },
      { starts_at: inDays(31), ends_at: null },
    ];
    await submit({ ...required, performances: dates });

    const again = [
      await submit({
        ...required,
        title: ` ${required.title}\r\n`,
        area: null,
        age_max: null,
        price_min: null,
        price_max: null,
        organiser_url: null,
        performances: [{ starts_at: inDays(31) }, { starts_at: inDays(30) }],
      }),
      // The caller can choose the zone in which Postgres writes times.
      await submit({ ...required, performances: dates }).setHeader(
        "Prefer",
        "timezone=America/New_York",
      ),
    ];

    expect(again.map(({ data }) => data)).toEqual(["repeated", "repeated"]);
    expect(await storedEvents()).toHaveLength(1);
  });

  test("a change of any detail makes another event", async () => {
    const changes = {
      title: `${TITLE} changed`,
      category: "workshop",
      description: "Another description",
      venue: "Another hall",
      address: "ul. Testova 2",
      area: "Люлин",
      age_min: 5,
      age_max: 10,
      price_min: 7,
      price_max: 13,
      organiser: "Another organiser",
      organiser_url: "https://example.test/other",
      contact_email: `another${EMAIL_END}`,
      performances: [{ starts_at: inDays(30), ends_at: inDays(30, "10:00") }],
    } satisfies typeof complete;
    await submit(complete);

    for (const [field, value] of Object.entries(changes)) {
      const { data } = await submit({ ...complete, [field]: value });
      expect(data, field).toBe("stored");
    }

    expect(await storedEvents()).toHaveLength(15);
  });
});

describe("at most 20 new events an hour", () => {
  beforeEach(() => runSql(removeSent));

  test("of 25 sent at once, 20 are stored", async () => {
    const answers = await Promise.all(
      Array.from({ length: 25 }, (_, n) => submit(titled(n))),
    );

    const count = (wanted: string) =>
      answers.filter(({ data }) => data === wanted).length;
    expect([count("stored"), count("too_many")]).toEqual([20, 5]);
    expect(await storedEvents()).toHaveLength(20);
  });

  test("the 21st waits for the 20th and is refused, a repeat isn't", async () => {
    const first = await Promise.all(
      Array.from({ length: 19 }, (_, n) => submit(titled(n))),
    );
    expect(first.map(({ data }) => data)).toEqual(Array(19).fill("stored"));
    // Stored but not yet visible to others, as with two calls at once.
    const twentieth = runSql(
      `perform public.submit_event(${asSql(titled("20th"))})`,
      "perform pg_sleep(4)",
    );
    await expect
      .poll(
        () =>
          selectSql(`select 1 from pg_stat_activity
            where wait_event = 'PgSleep' and query like '%${TITLE} 20th%'`),
        { timeout: 10_000 },
      )
      .toHaveLength(1);

    const [waited] = await selectSql(
      `select public.submit_event(${asSql(titled("21st"))}) as answer`,
    );
    await twentieth;

    expect(waited).toEqual({ answer: "too_many" });
    expect((await submit(titled("21st"))).data).toBe("too_many");
    expect((await submit(titled("20th"))).data).toBe("repeated");
    expect(await storedEvents()).toHaveLength(20);

    // When the oldest is just within the hour, and then just past it.
    const sentAgo = (minutes: number) =>
      runSql(`update public.event_submissions
        set submitted_at = now() - interval '${minutes} minutes'
        where event_id = (select id from public.events
          where title = '${TITLE} 0')`);
    await sentAgo(58);
    expect((await submit(titled("21st"))).data).toBe("too_many");
    await sentAgo(61);
    expect((await submit(titled("21st"))).data).toBe("stored");
    expect((await submit(titled("22nd"))).data).toBe("too_many");
  });
});

describe("what the form offers", () => {
  // Stores each and undoes it at once, so that the limit doesn't matter.
  const acceptAndUndo = (field: string, value: string) => `
    begin
      perform public.submit_event(${asSql({ ...required, [field]: value })});
      raise exception using errcode = 'KE999';
    exception when sqlstate 'KE999' then null;
    end`;

  test("every district and category is accepted", async () => {
    await runSql(
      ...Object.values(AREA_NAMES).map((name) => acceptAndUndo("area", name)),
      ...CATEGORIES.map((name) => acceptAndUndo("category", name)),
    );
  });

  test("the function knows no other districts", async () => {
    // They are the only words in Cyrillic in it.
    const rows = await selectSql(`
      select (regexp_matches(prosrc, '''([А-Я][^'']*)''', 'g'))[1] as name
      from pg_proc where oid = 'public.store_submission(jsonb, uuid)'::regprocedure
    `);

    expect(rows.map(({ name }) => name).sort()).toEqual(
      Object.values(AREA_NAMES).sort(),
    );
  });
});

describe("refusing", () => {
  beforeAll(() => runSql(removeSent));

  const performing = (...performances: unknown[]) => ({ performances });
  const at = (starts_at: unknown, ends_at: unknown = null) =>
    performing({ starts_at, ends_at });
  const MOMENT = "must be a moment like 2027-01-10T09:00:00.000Z";
  const START = `Performance 1: starts_at ${MOMENT}`;
  const AGE = "must be a whole number from 0 to 12";
  const PRICE =
    "must be an amount from 0 to 999999.99 with at most two decimals";
  const TOGETHER = "price_min and price_max must be given together";
  const COUNT = "performances must be a list of 1 to 10";
  const texts = [
    ["title", 120],
    ["description", 2000],
    ["venue", 120],
    ["address", 200],
    ["organiser", 120],
    ["contact_email", 254],
  ] as const;

  // The whole message is compared, so it can't hold anything that was sent.
  test.each<[string, object, string]>([
    ...[...texts.map(([field]) => field), "category", "age_min"].flatMap(
      (field): [string, object, string][] => [
        [`no ${field}`, { [field]: undefined }, `${field} is missing`],
        [`${field} null`, { [field]: null }, `${field} is missing`],
      ],
    ),
    ...[...texts.map(([field]) => field), "category"].flatMap(
      (field): [string, object, string][] => [
        [`an empty ${field}`, { [field]: "" }, `${field} is missing`],
        [
          `a blank ${field}`,
          { [field]: " \t\r\n\u00a0\ufeff" },
          `${field} is missing`,
        ],
        // Blank for Postgres, though not for JavaScript.
        [`${field} of U+0085`, { [field]: "\u0085" }, `${field} is missing`],
      ],
    ),
    ...[
      ...texts.map(([field]) => field),
      "category",
      "area",
      "organiser_url",
    ].flatMap((field): [string, object, string][] =>
      [77123, true, ["secret"], { secret: "secret" }].map((value) => [
        `${field} as ${JSON.stringify(value)}`,
        { [field]: value },
        `${field} must be text`,
      ]),
    ),
    ...texts.map(([field, limit]): [string, object, string] => [
      `a ${field} that is too long`,
      { [field]: "я".repeat(limit + 1) },
      `${field} must have at most ${limit} characters`,
    ]),
    [
      "a link that is too long",
      { organiser_url: "https://example.test/".padEnd(501, "a") },
      "organiser_url must have at most 500 characters",
    ],
    ...[
      "javascript:alert(1)",
      "www.example.org",
      "https://",
      "https://example.test/a page",
      "https://example.test/\njavascript:alert(1)",
      "",
    ].map((organiser_url): [string, object, string] => [
      `the link ${JSON.stringify(organiser_url)}`,
      { organiser_url },
      "organiser_url must be an http or https address",
    ]),
    ...[
      "nobody",
      "nobody@example",
      "@example.test",
      "no body@example.test",
      "a@b@example.test",
      "nobody@example.test\nother@example.test",
    ].map((contact_email): [string, object, string] => [
      `the email ${JSON.stringify(contact_email)}`,
      { contact_email },
      "contact_email must be an email address",
    ]),
    ["an unknown category", { category: "circus" }, "category is unknown"],
    ...["Център", "lozenets", "лозенец", ""].map(
      (area): [string, object, string] => [
        `the district "${area}"`,
        { area },
        "area must be a district of Sofia",
      ],
    ),
    ...["age_min", "age_max"].flatMap((field) =>
      [-1, 13, 4.5, 1e30].map((value): [string, object, string] => [
        `${field} ${value}`,
        { [field]: value },
        `${field} ${AGE}`,
      ]),
    ),
    ...["age_min", "age_max", "price_min", "price_max"].flatMap((field) =>
      ["5", "secret", true, [5], {}].map((value): [string, object, string] => [
        `${field} as ${JSON.stringify(value)}`,
        { [field]: value },
        `${field} must be a number`,
      ]),
    ),
    [
      "the oldest age below the youngest",
      { age_min: 8, age_max: 7 },
      "age_max must not be below age_min",
    ],
    ...["price_min", "price_max"].flatMap((field) =>
      [-0.01, 7.505, 1000000, 1e30].map((value): [string, object, string] => [
        `${field} ${value}`,
        { price_min: 5, price_max: 5, [field]: value },
        `${field} ${PRICE}`,
      ]),
    ),
    ["only a lowest price", { price_max: null }, TOGETHER],
    ["only a highest price", { price_min: null }, TOGETHER],
    [
      "the highest price below the lowest",
      { price_min: 12, price_max: 8 },
      "price_max must not be below price_min",
    ],
    ["no performances", { performances: undefined }, COUNT],
    ["performances null", { performances: null }, COUNT],
    ["an empty list of performances", performing(), COUNT],
    ["performances as text", { performances: "secret" }, COUNT],
    ["performances as an object", { performances: { secret: 1 } }, COUNT],
    [
      "eleven dates",
      performing(
        ...Array.from({ length: 11 }, (_, n) => ({ starts_at: inDays(n + 1) })),
      ),
      COUNT,
    ],
    ...["secret", 5, null, [inDays(30)]].map(
      (performance): [string, object, string] => [
        `${JSON.stringify(performance)} as a performance`,
        performing(performance),
        "Performance 1 must be an object",
      ],
    ),
    [
      "an unknown key in a performance",
      performing({ starts_at: inDays(30), secret: "secret" }),
      "Performance 1 has an unknown key",
    ],
    ["a performance without a start", performing({}), START],
    ["an end without a start", performing({ ends_at: inDays(30) }), START],
    ...[
      null,
      5,
      "",
      "secret",
      "infinity",
      "tomorrow",
      inDays(30).slice(0, 10),
      inDays(30).replace("Z", ""),
      inDays(30).replace("Z", "+02:00"),
      inDays(30).replace("T", " "),
      inDays(30, "24:00"),
      inDays(30, "09:60"),
      // The pages show no seconds, so two such starts would look the same.
      inDays(30).replace(":00.000Z", ":30.000Z"),
      `${inDays(30)}\n`,
      "2027-02-30T09:00:00.000Z",
      "2027-13-01T09:00:00.000Z",
      "0000-01-01T09:00:00.000Z",
    ].map((start): [string, object, string] => [
      `the start ${JSON.stringify(start)}`,
      at(start),
      START,
    ]),
    ...[5, "", "secret", "infinity", "2027-02-30T09:00:00.000Z"].map(
      (end): [string, object, string] => [
        `the end ${JSON.stringify(end)}`,
        at(inDays(30), end),
        `Performance 1: ends_at ${MOMENT}`,
      ],
    ),
    [
      "a start that has passed",
      at(fromNow(-60 * 1000)),
      "Performance 1: starts_at must be later than now",
    ],
    [
      "a start more than a year ahead",
      at(inDays(368)),
      "Performance 1: starts_at must be at most a year ahead",
    ],
    [
      "an end at the start",
      at(inDays(30), inDays(30)),
      "Performance 1: ends_at must be later than starts_at",
    ],
    [
      "an end before the start",
      at(inDays(30), inDays(30, "08:59")),
      "Performance 1: ends_at must be later than starts_at",
    ],
    [
      // 23:00 in UTC is past midnight in Sofia, all year round.
      "an end on the next day in Sofia",
      at(inDays(30), inDays(30, "23:00")),
      "Performance 1: ends_at must be on the same day in Sofia",
    ],
    [
      "the same start twice",
      performing(
        { starts_at: inDays(30), ends_at: null },
        { starts_at: inDays(30), ends_at: inDays(30, "10:00") },
      ),
      "Performance 2: starts_at is there twice",
    ],
    [
      "one invalid performance after a valid one",
      performing({ starts_at: inDays(30) }, { starts_at: "secret" }),
      `Performance 2: starts_at ${MOMENT}`,
    ],
    ...[
      { is_published: true },
      { is_published: false },
      { source: "secret" },
      { source_key: "secret" },
      { checked_at: inDays(0) },
      { id: "00000000-0000-4000-8000-000000000601" },
      { submitted_at: inDays(0) },
      { "secret@example.test": null },
    ].map((extra): [string, object, string] => [
      `the unknown key ${JSON.stringify(extra)}`,
      extra,
      "The submission has an unknown key",
    ]),
  ])("%s", async (_case, changes, message) => {
    const { data, error } = await submit({ ...complete, ...changes });

    expect(data).toBeNull();
    expect({ ...error }).toMatchObject({
      code: "22023",
      message,
      details: null,
      hint: null,
    });
  });

  test.each<[string, unknown]>([
    ["null", null],
    ["text", "secret"],
    ["a list", [complete]],
    ["a number", 5],
  ])("%s as the submission", async (_case, submission) => {
    const { error } = await submit(submission);

    expect({ ...error }).toMatchObject({
      code: "22023",
      message: "The submission must be an object",
      details: null,
      hint: null,
    });
  });

  test("an end more than 24 hours later, on the day that has 25", async () => {
    const lastSundayOfOctober = (year: number) => {
      const day = new Date(Date.UTC(year, 9, 31));
      return new Date(day.getTime() - day.getUTCDay() * DAY);
    };
    const year = new Date().getUTCFullYear();
    const sunday = [year, year + 1]
      .map(lastSundayOfOctober)
      .find((day) => day.getTime() > Date.now() + DAY)!;
    // 00:00 and 23:30 in Sofia.
    const start = new Date(sunday.getTime() - 3 * 60 * 60 * 1000);
    const end = new Date(sunday.getTime() + 21.5 * 60 * 60 * 1000);

    const { error } = await submit({
      ...required,
      ...at(start.toISOString(), end.toISOString()),
    });

    // Not the table's own refusal, which writes the record into the log.
    expect(error?.code).toBe("22023");
    // For a few days a year this Sunday is more than a year ahead.
    const inAYear = new Date();
    inAYear.setUTCFullYear(inAYear.getUTCFullYear() + 1);
    expect(error?.message).toBe(
      start < inAYear
        ? "Performance 1: ends_at must be within 24 hours of starts_at"
        : "Performance 1: starts_at must be at most a year ahead",
    );
  });

  test("nothing of all this was stored", async () => {
    expect(await storedEvents()).toEqual([]);
  });
});

describe("who may do what", () => {
  beforeAll(async () => {
    await runSql(removeSent);
    expect((await submit(required)).data).toBe("stored");
  });

  test.each([
    { who: "a visitor", client: () => visitor },
    { who: "a signed-in user", client: () => signedIn },
    { who: "the collection job", client: () => job },
  ])("$who can't read or change who sent an event", async ({ client }) => {
    const senders = () => client().from("event_submissions");
    const read = () =>
      selectSql(`select s.* from public.event_submissions s
        where s.contact_email like '%${EMAIL_END}'`);
    const before = await read();
    const event_id = before[0].event_id as string;

    const attempts = {
      read: await senders().select("contact_email"),
      readTime: await senders().select("submitted_at"),
      add: await senders().insert({
        event_id,
        contact_email: `added${EMAIL_END}`,
        fingerprint: "\\x00",
      }),
      change: await senders()
        .update({ contact_email: `changed${EMAIL_END}` })
        .eq("event_id", event_id),
      delete: await senders().delete().eq("event_id", event_id),
    };

    for (const [attempt, { error }] of Object.entries(attempts)) {
      expect(error?.code, attempt).toBe("42501");
    }
    expect(before).toHaveLength(1);
    expect(await read()).toEqual(before);
  });

  test("row-level security is on, without any policy", async () => {
    // A second lock, should somebody grant a right by mistake.
    expect(
      await selectSql(`select relrowsecurity as is_on, (
          select count(*)::int from pg_policy where polrelid = c.oid
        ) as policies
        from pg_class c where oid = 'public.event_submissions'::regclass`),
    ).toEqual([{ is_on: true, policies: 0 }]);
  });

  test.each([
    { who: "a signed-in user", client: () => signedIn },
    { who: "the collection job", client: () => job },
  ])("$who can't send an event", async ({ client }) => {
    const { error } = await submit(titled("refused"), client());

    expect(error?.code).toBe("42501");
    expect(await storedEvents()).toHaveLength(1);
  });
});
