import { parse } from "node-html-parser";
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

/** The parts of the page in order, and where its header leads. */
async function openWithHeader(address: string) {
  const response = await fetch(new URL(address, siteUrl));
  const page = parse(await response.text());
  return {
    status: response.status,
    parts: page.querySelectorAll("header, main").map((part) => part.rawTagName),
    links: page
      .querySelectorAll("header a")
      .map((link) => [
        link.text,
        link.getAttribute("href"),
        link.getAttribute("target"),
      ]),
  };
}

const WITH_HEADER = {
  parts: ["header", "main"],
  links: [["Детски събития в София", "/", undefined]],
};

test.each([
  ["a shared event", eventPage, 200],
  ["the page after sending an event", "/submit-event/sent", 200],
  ["the terms", "/terms", 200],
  ["an unknown address", "/nyama-takava", 404],
  ["a list that doesn't exist", "/?page=0", 404],
])(
  "the site's name leads home from %s",
  async (_name, address, status) => {
    database.answerWithEvents([event]);

    expect(await openWithHeader(address)).toEqual({ status, ...WITH_HEADER });
  },
  30_000,
);

test("on the form for an event the site's name opens a new tab", async () => {
  expect(await openWithHeader("/submit-event")).toEqual({
    status: 200,
    parts: ["header", "main"],
    links: [
      ["Детски събития в София (отваря се в нов раздел)", "/", "_blank"],
    ],
  });
}, 30_000);

test.each([
  ["the home page", "/"],
  ["an event page", eventPage],
])(
  "the site's name leads home when %s can't be shown",
  async (_name, address) => {
    const shown = await database.whileUnreachable(() =>
      openWithHeader(address),
    );

    expect(shown).toEqual({ status: 503, ...WITH_HEADER });
  },
  30_000,
);

test("on the home page the site's name is the main heading and no link", async () => {
  const page = parse(await (await fetch(siteUrl)).text());
  const named = (selector: string) =>
    page
      .querySelectorAll(selector)
      .filter(({ text }) => text === "Детски събития в София");

  expect(named("h1")).toHaveLength(1);
  expect(named("a")).toEqual([]);
}, 30_000);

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

const MADE_UP_NOTICE = /Пробна версия|измислен/i;

test.each([
  ["the home page", "/", 200],
  ["a shared event page", eventPage, 200],
  ["the 404 page", "/nyama-takava", 404],
])(
  "%s doesn't say that the events are made up",
  async (_name, address, status) => {
    database.answerWithEvents([event]);

    const response = await fetch(new URL(address, siteUrl));

    expect(response.status).toBe(status);
    expect(await response.text()).not.toMatch(MADE_UP_NOTICE);
  },
  30_000,
);

test("the 503 page doesn't say that the events are made up", async () => {
  const response = await database.whileUnreachable(() =>
    fetch(new URL(eventPage, siteUrl)),
  );

  expect(response.status).toBe(503);
  expect(await response.text()).not.toMatch(MADE_UP_NOTICE);
}, 30_000);
