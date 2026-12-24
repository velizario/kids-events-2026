import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

import { startApp } from "./app-server";
import type { EventRow } from "./stand-in-database";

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

const ID = "5eed0000-0000-4000-8000-000000000001";
const START = "2099-01-09T08:30:00Z";

const event: EventRow = {
  event_id: ID,
  title: "Приказка за снежното мече",
  category: "theatre",
  area: "Център",
  age_min: 3,
  age_max: 7,
  price_min: 8,
  price_max: 8,
  description: null,
  venue: "Примерен куклен театър",
  address: "ул. „Примерна“ 1",
  organiser: null,
  organiser_url: null,
  performances: [
    { starts_at: START, ends_at: "2099-01-09T09:15:00Z" },
    { starts_at: "2099-01-10T08:30:00Z", ends_at: null },
  ],
  last_performance: { starts_at: "2099-01-10T08:30:00Z", ends_at: null },
  checked_at: null,
};

async function fetchFile(start: string | null = START, id = ID) {
  const address = new URL(`/events/${id}/calendar.ics`, siteUrl);
  if (start !== null) address.searchParams.set("start", start);
  const response = await fetch(address);
  return {
    status: response.status,
    headers: response.headers,
    body: await response.text(),
  };
}

test("a remaining performance has a calendar file", async () => {
  database.answerWithEvents([event]);
  const before = Date.now();

  const { status, headers, body } = await fetchFile();

  expect(status).toBe(200);
  expect(headers.get("content-type")).toBe("text/calendar; charset=utf-8");
  expect(headers.get("cache-control")).toBe("no-store");
  // An iPhone only offers to add a file that isn't marked as a download.
  expect(headers.get("content-disposition")).toBeNull();

  const text = body.replaceAll("\r\n ", "");
  expect(text).toContain("\r\nDTSTART:20990109T083000Z\r\n");
  expect(text).toContain("\r\nDTEND:20990109T091500Z\r\n");
  expect(text).toContain("\r\nSUMMARY:Приказка за снежното мече\r\n");
  expect(text).toContain(
    "\r\nLOCATION:Примерен куклен театър\\, ул. „Примерна“ 1\\, София\r\n",
  );
  expect(text).toContain(
    `\r\nURL:${new URL(`/events/${ID}`, siteUrl).href}\r\n`,
  );

  expect(database.calls).toHaveLength(1);
  const asOf = Date.parse(String(database.calls[0].body.as_of));
  expect(asOf).toBeGreaterThanOrEqual(before);
  expect(asOf).toBeLessThanOrEqual(Date.now());
}, 30_000);

test("each start has its own file", async () => {
  database.answerWithEvents([event]);

  const { status, body } = await fetchFile("2099-01-10T08:30:00Z");

  expect(status).toBe(200);
  expect(body).toContain("\r\nDTSTART:20990110T083000Z\r\n");
  expect(body).not.toContain("DTEND");
}, 30_000);

function expectNotFound({ status, headers, body }: Awaited<ReturnType<typeof fetchFile>>) {
  expect(status).toBe(404);
  expect(headers.get("cache-control")).toBe("no-store");
  expect(body).toBe("");
}

test.each([
  null,
  "",
  "2099-01-11T08:30:00Z",
  // The same moment, written differently.
  "2099-01-09T08:30:00.000Z",
])("the start %j is a 404", async (start) => {
  database.answerWithEvents([event]);

  expectNotFound(await fetchFile(start));
}, 30_000);

test("a performance that is over has no file", async () => {
  const last = { starts_at: "2020-12-25T09:00:00Z", ends_at: null };
  database.answerWithEvents([
    { ...event, performances: [], last_performance: last },
  ]);

  expectNotFound(await fetchFile(last.starts_at));
}, 30_000);

test("an unpublished or unknown event has no file", async () => {
  // The database returns no row for either.
  expectNotFound(await fetchFile());
  expect(logged.join("\n")).not.toContain("event_details_failed");
}, 30_000);

test("an invalid event ID is a 404 without asking the database", async () => {
  expectNotFound(await fetchFile(START, "abc"));
  expect(database.calls).toEqual([]);
}, 30_000);

test("a database that can't be reached gives a 503", async () => {
  database.answerWithEvents([event]);

  const { status, headers, body } = await database.whileUnreachable(() =>
    fetchFile(),
  );

  expect(status).toBe(503);
  expect(headers.get("cache-control")).toBe("no-store");
  expect(body).toBe("");
  await expect
    .poll(
      () => logged.filter((line) => line.includes("event_details_failed")),
      { timeout: 5_000 },
    )
    .toHaveLength(1);
}, 30_000);

test("a cancelled event has no calendar file", async () => {
  database.answerWithEvents([{ ...event, is_cancelled: true }]);
  expect((await fetchFile()).status).toBe(404);
});
