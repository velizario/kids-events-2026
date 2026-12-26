import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

import { startApp } from "./app-server";
import type { EventRow } from "./stand-in-database";
import { startStandInEmailService } from "./stand-in-email-service";

let app: Awaited<ReturnType<typeof startApp>>;
let service: Awaited<ReturnType<typeof startStandInEmailService>>;

const ID = "5eed0000-0000-4000-8000-000000000001";
const EVENT = `/events/${ID}`;
const START = "2099-01-09T08:30:00Z";
const event: EventRow = {
  event_id: ID,
  title: "Приказка",
  category: "theatre",
  area: null,
  age_min: null,
  age_max: null,
  price_min: null,
  price_max: null,
  description: null,
  venue: null,
  address: null,
  organiser: null,
  organiser_url: null,
  performances: [{ starts_at: START, ends_at: null }],
  last_performance: { starts_at: START, ends_at: null },
  checked_at: null,
};
const PHONE = "Mozilla/5.0 (Linux; Android 16) Chrome/143.0.0.0 Mobile";

beforeAll(async () => {
  service = await startStandInEmailService();
  app = await startApp({ emailSettings: service.settings });
}, 60_000);
beforeEach(() => {
  app.reset();
  app.database.answerWithEvents([event]);
});
afterAll(async () => {
  await app?.stop();
  await service?.stop();
});

async function ask(
  path: string,
  { method = "GET", ...headers }: Record<string, string> = {},
) {
  const response = await fetch(new URL(path, app.siteUrl), {
    method,
    headers: { "User-Agent": PHONE, ...headers },
  });
  await response.text();
  return response.status;
}
const counted = () => app.database.counted;
/** Long enough for a count that shouldn't come. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

test("Parent opens an event from a search engine: a visit and a view", async () => {
  expect(await ask(EVENT, { Referer: "https://search.example/" })).toBe(200);
  await expect.poll(counted).toEqual(["visit", "view"]);
  const { body } = app.database.calls.find(({ path }) =>
    path.endsWith("/count_visits"),
  )!;
  // Nothing about the visitor or the event.
  expect(body).toEqual({
    site_key: service.settings.SITE_KEY,
    kinds: ["visit", "view"],
  });
});

test("Robot, and an event that isn't there: nothing", async () => {
  await ask(EVENT, { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" });
  app.database.answerWithEvents([]);
  expect(await ask(EVENT)).toBe(404);
  await settle();
  expect(counted()).toEqual([]);
});

test("a click counts only from the site's own page", async () => {
  const own = { method: "POST", Origin: new URL(app.siteUrl).origin };
  expect(await ask("/count-click", own)).toBe(204);
  await expect.poll(counted).toEqual(["click"]);
  expect(
    await ask("/count-click", { ...own, Origin: "https://other.example" }),
  ).toBe(403);
  expect(await ask("/count-click", { method: "POST" })).toBe(403);
  expect(await ask("/count-click")).toBe(404);
  expect(await ask("/count-click", { ...own, "User-Agent": "a bot" })).toBe(204);
  await settle();
  expect(counted()).toEqual(["click"]);
});

test("counting fails: the page is there, and the log has the request's ID and the code", async () => {
  app.database.failFunction("count_visits");
  expect(await ask(EVENT, { "cf-ray": "test-ray-1" })).toBe(200);
  const logged = () =>
    /\{"event":"count_failed".*\}/.exec(app.logged.join("\n"))?.[0] ?? "{}";
  await expect.poll(() => JSON.parse(logged())).toEqual({
    event: "count_failed",
    requestId: "test-ray-1",
    code: "XX000",
  });
});
