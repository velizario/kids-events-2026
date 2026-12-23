import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";

import { safePort } from "./safe-port";
import { type EventRow, startStandInDatabase } from "./stand-in-database";

// Runs the real app in Cloudflare's local runtime, against a stand-in database
// without events, so these tests never leave this machine.
let database: Awaited<ReturnType<typeof startStandInDatabase>>;
let server: ViteDevServer;
let siteUrl: string;

beforeAll(async () => {
  database = await startStandInDatabase();
  process.env.CLOUDFLARE_INCLUDE_PROCESS_ENV = "true";
  process.env.SUPABASE_URL = database.url;
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-key";

  server = await createServer({
    server: { host: "127.0.0.1", port: await safePort() },
    logLevel: "error",
  });
  await server.listen();
  siteUrl = server.resolvedUrls!.local[0];
}, 60_000);

afterAll(async () => {
  await server?.close();
  await database?.stop();
});

test("the home page is rendered on the server in Bulgarian", async () => {
  const response = await fetch(siteUrl);
  const html = await response.text();

  expect(response.status).toBe(200);
  expect(html).toContain('<html lang="bg">');
  expect(html).toContain("Детски събития в София</h1>");
}, 30_000);

test("an unknown address answers with a 404 page", async () => {
  const response = await fetch(new URL("/nyama-takava", siteUrl));

  expect(response.status).toBe(404);
  expect(await response.text()).toContain("Страницата не е намерена");
}, 30_000);

test("the 404 page has a title and a link to the home page", async () => {
  const response = await fetch(new URL("/nyama-takava", siteUrl));
  const html = await response.text();

  expect(html).toContain(
    "<title>Страницата не е намерена | Детски събития в София</title>",
  );
  expect(html).toMatch(/<a [^>]*href="\/"[^>]*>Към началото<\/a>/);
}, 30_000);

test("the health check reports a database that can't be reached", async () => {
  const response = await database.whileUnreachable(() =>
    fetch(new URL("/health", siteUrl)),
  );

  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    site: "ok",
    database: "unavailable",
  });
}, 30_000);

const EVENT_ID = "5eed0000-0000-4000-8000-000000000001";
const START = "2099-01-09T08:30:00Z";

const event: EventRow = {
  event_id: EVENT_ID,
  title: "Приказка за снежното мече",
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
  organiser_url: "https://example.org/meche",
  performances: [{ starts_at: START, ends_at: null }],
  last_performance: { starts_at: START, ends_at: null },
  checked_at: null,
};

const eventPage = `/events/${EVENT_ID}`;
const calendarFile = `${eventPage}/calendar.ics?start=${encodeURIComponent(START)}`;

const HTML = "text/html";
const JSON_TYPE = "application/json";

async function expectUnlisted(
  address: string,
  status: number,
  contentType: string | null,
  cacheControl: string | null,
) {
  const response = await fetch(new URL(address, siteUrl));
  await response.arrayBuffer();

  expect(response.status).toBe(status);
  expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  expect(response.headers.get("referrer-policy")).toBe("same-origin");
  expect(response.headers.get("content-type")?.split(";")[0] ?? null).toBe(
    contentType,
  );
  expect(response.headers.get("cache-control")).toBe(cacheControl);
}

test.each([
  ["the home page", "/", 200, HTML, null],
  ["an event page", eventPage, 200, HTML, null],
  ["a calendar file", calendarFile, 200, "text/calendar", "no-store"],
  ["more events", "/upcoming-events?page=1&from=2026-01-05T18:30:15.250Z", 200, JSON_TYPE, "no-store"],
  ["the health check", "/health", 200, JSON_TYPE, "no-store"],
  ["an unknown address", "/nyama-takava", 404, HTML, null],
])(
  "%s must not be listed and doesn't pass on the address",
  async (_name, address, status, contentType, cacheControl) => {
    database.answerWithEvents([event]);
    if (address === "/health") {
      database.answerWith((_request, response) => response.end("true"));
    }
    await expectUnlisted(address, status, contentType, cacheControl);
  },
  30_000,
);

test.each([
  ["the home page", "/", HTML, null],
  ["the health check", "/health", JSON_TYPE, "no-store"],
])(
  "%s without a database must not be listed",
  async (_name, address, contentType, cacheControl) => {
    await database.whileUnreachable(() =>
      expectUnlisted(address, 503, contentType, cacheControl),
    );
  },
  30_000,
);

// Before any other text of the page, so it is at the top without scripts.
const NOTICE_FIRST =
  /<body[^>]*>(<[a-z][^>]*>)*Пробна версия\. Събитията са измислени\.</;

test.each([
  ["the home page", "/", 200],
  ["a shared event page", eventPage, 200],
  ["the 404 page", "/nyama-takava", 404],
])(
  "%s says at the top that the events are made up",
  async (_name, address, status) => {
    database.answerWithEvents([event]);

    const response = await fetch(new URL(address, siteUrl));

    expect(response.status).toBe(status);
    expect(await response.text()).toMatch(NOTICE_FIRST);
  },
  30_000,
);

test("the 503 page says at the top that the events are made up", async () => {
  const response = await database.whileUnreachable(() =>
    fetch(new URL(eventPage, siteUrl)),
  );

  expect(response.status).toBe(503);
  expect(await response.text()).toMatch(NOTICE_FIRST);
}, 30_000);
