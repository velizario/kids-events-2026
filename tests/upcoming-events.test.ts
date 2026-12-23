import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

import { startApp } from "./app-server";
import type { CardRow } from "./stand-in-database";

// Runs the real app against a stand-in database.
let app: Awaited<ReturnType<typeof startApp>>;
let database: (typeof app)["database"];
let siteUrl: string;
let logged: string[];

beforeAll(async () => {
  app = await startApp();
  ({ database, siteUrl, logged } = app);
}, 60_000);

beforeEach(() => app.reset());

afterAll(() => app?.stop());

const FROM = "2026-01-05T18:30:15.250Z";

function row(number: number): CardRow {
  return {
    event_id: `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`,
    day: "2027-01-08",
    title: `Събитие ${number}`,
    category: "theatre",
    area: null,
    age_min: 3,
    age_max: null,
    price_min: 7.5,
    price_max: 12,
    performances: [{ starts_at: "2027-01-08T09:00:00Z", ends_at: null }],
  };
}

const rows = (count: number) =>
  Array.from({ length: count }, (_, index) => row(index + 1));

async function ask(query: Record<string, string>, init?: RequestInit) {
  const address = new URL("/upcoming-events", siteUrl);
  address.search = new URLSearchParams(query).toString();
  const response = await fetch(address, init);
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(response.headers.get("cache-control")).toBe("no-store");
  const body = (await response.json()) as {
    cards?: unknown[];
    hasMore?: boolean;
  };
  return { status: response.status, body };
}

test("the next cards come as data for the page and moment", async () => {
  database.answerWithRows(rows(51));

  const { status, body } = await ask({ page: "2", from: FROM });

  expect(status).toBe(200);
  expect(body.hasMore).toBe(true);
  expect(body.cards).toHaveLength(25);
  expect(body.cards?.[0]).toEqual({
    eventId: "00000000-0000-4000-8000-000000000026",
    day: "2027-01-08",
    title: "Събитие 26",
    category: "theatre",
    area: null,
    ageMin: 3,
    ageMax: null,
    priceMin: 7.5,
    priceMax: 12,
    performances: [{ startsAt: "2027-01-08T09:00:00Z", endsAt: null }],
  });
  expect(database.calls).toEqual([
    {
      path: "/rest/v1/rpc/upcoming_event_cards",
      body: { as_of: FROM, page_size: 26, page_offset: 25 },
    },
  ]);
}, 30_000);

test.each([
  ["1", 0],
  ["400", 9975],
])("page %s starts after %i cards", async (page, offset) => {
  const { status, body } = await ask({ page, from: FROM });

  expect(status).toBe(200);
  expect(body).toEqual({ cards: [], hasMore: false });
  expect(database.calls.map((call) => call.body)).toEqual([
    { as_of: FROM, page_size: 26, page_offset: offset },
  ]);
}, 30_000);

async function expectNotFound(query: Record<string, string>) {
  expect(await ask(query)).toEqual({
    status: 404,
    body: { error: "not_found" },
  });
  expect(database.calls).toEqual([]);
}

test.each(["", "0", "401", "-1", "1.5", "01", "abc"])(
  "page number %j is a 404 without asking the database",
  (page) => expectNotFound({ page, from: FROM }),
  30_000,
);

test.each(["", "abc", "2026-01-05", "2026-02-30T00:00:00.000Z"])(
  "moment %j is a 404 without asking the database",
  (from) => expectNotFound({ page: "2", from }),
  30_000,
);

test("a moment in the future is a 404 without asking the database", async () => {
  const from = new Date(Date.now() + 60_000).toISOString();

  await expectNotFound({ page: "2", from });
}, 30_000);

test.each<[string, Record<string, string>]>([
  ["the page number", { from: FROM }],
  ["the moment", { page: "2" }],
  ["both", {}],
])("an address without %s is a 404", (_, query) => expectNotFound(query), 30_000);

test("a database failure is a 503 without details, and is logged", async () => {
  database.answerWith((_request, response) => {
    response.statusCode = 404;
    response.setHeader("Content-Type", "application/json");
    response.end(
      JSON.stringify({ code: "PGRST202", message: "Function not found" }),
    );
  });

  const answer = await ask(
    { page: "2", from: FROM },
    { headers: { "cf-ray": "test-ray-4" } },
  );

  expect(answer).toEqual({ status: 503, body: { error: "unavailable" } });
  const failures = () =>
    logged.filter((message) => message.includes("event_list_failed"));
  await expect.poll(failures, { timeout: 5_000 }).toHaveLength(1);
  expect(failures()[0]).toContain(
    JSON.stringify({
      event: "event_list_failed",
      requestId: "test-ray-4",
      code: "PGRST202",
      reason: "Function not found",
    }),
  );
}, 30_000);

test("the filters are those of the page", async () => {
  database.answerWithRows([row(1), { ...row(2), is_match: false }]);

  const { status, body } = await ask({
    age: "5",
    day: "6",
    page: "1",
    from: FROM,
  });

  expect(status).toBe(200);
  expect(body.cards).toEqual([
    expect.not.objectContaining({ unsure: expect.anything() }),
    expect.objectContaining({ title: "Събитие 2", unsure: true }),
  ]);
  expect(database.calls.map((call) => call.body)).toEqual([
    {
      as_of: FROM,
      page_size: 26,
      page_offset: 0,
      on_weekdays: [6],
      for_age: 5,
    },
  ]);
}, 30_000);

test.each<Record<string, string>>([
  { day: "8" },
  { age: "13" },
  { area: "x" },
  { price: "15" },
])(
  "the filter %j is a 404 without asking the database",
  (filter) => expectNotFound({ ...filter, page: "1", from: FROM }),
  30_000,
);

test("a failure with filters is logged without them", async () => {
  const answer = await database.whileUnreachable(() =>
    ask({ age: "7", area: "lozenets", page: "1", from: FROM }),
  );

  expect(answer.status).toBe(503);
  await expect
    .poll(() => logged.filter((line) => line.includes("event_list_failed")), {
      timeout: 5_000,
    })
    .toHaveLength(1);
  expect(logged.join("\n")).not.toMatch(/lozenets|Лозенец|age=/);
}, 30_000);
