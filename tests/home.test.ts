import { createLogger, createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

import { startStandInDatabase, type CardRow } from "./stand-in-database";

// Runs the real app against a stand-in database. The app uses the real clock,
// so dates that depend on the current year are worked out from it.
let database: Awaited<ReturnType<typeof startStandInDatabase>>;
let server: ViteDevServer;
let siteUrl: string;
let logged: string[] = [];

beforeAll(async () => {
  database = await startStandInDatabase();
  process.env.CLOUDFLARE_INCLUDE_PROCESS_ENV = "true";
  process.env.SUPABASE_URL = database.url;
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-key";

  const logger = createLogger("info");
  logger.info = logger.warn = logger.error = (message) => {
    logged.push(message);
  };

  server = await createServer({
    server: { host: "127.0.0.1", port: 0 },
    customLogger: logger,
  });
  await server.listen();
  siteUrl = server.resolvedUrls!.local[0];
}, 60_000);

beforeEach(() => {
  logged = [];
  database.calls.length = 0;
  database.answerWithRows([]);
});

afterAll(async () => {
  await server?.close();
  await database?.stop();
});

const ALL_SHOWN = "Това са всички събития.";
const NONE_UPCOMING = "В момента няма предстоящи събития.";
const NO_MORE = "Няма повече събития.";

function row(number: number, day: string): CardRow {
  return {
    event_id: `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`,
    day,
    title: `Събитие ${number}`,
    category: "theatre",
    area: "Център",
    age_min: 3,
    age_max: 7,
    price_min: 8,
    price_max: 8,
    performances: [
      { starts_at: `${day}T09:00:00Z`, ends_at: `${day}T10:00:00Z` },
    ],
  };
}

/** Numbered from 1; the first 20 are on one day and the rest on the next. */
function rows(count: number): CardRow[] {
  return Array.from({ length: count }, (_, index) =>
    row(index + 1, index < 20 ? "2027-01-08" : "2027-01-09"),
  );
}

/** What a browser without scripts gets, without React's text markers. */
async function open(address: string, init?: RequestInit) {
  const response = await fetch(new URL(address, siteUrl), init);
  const html = (await response.text())
    .replace(/<script\b.*?<\/script>/gs, "")
    .replaceAll("<!-- -->", "");
  return { status: response.status, html };
}

function textsOf(html: string, tag: string): string[] {
  return [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>(.*?)</${tag}>`, "gs"))]
    .map((match) => match[1].replace(/<[^>]*>/g, ""));
}

/** The address each link leads to, by the text of the link. */
function linksOf(html: string): Record<string, string> {
  return Object.fromEntries(
    [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gs)].map(
      ([, href, text]) => [text, href],
    ),
  );
}

const titles = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `Събитие ${from + i}`);

test("the first page has 25 cards by day and a link to the rest", async () => {
  database.answerWithRows(rows(30));
  const before = Date.now();

  const { status, html } = await open("/");

  expect(status).toBe(200);
  expect(textsOf(html, "h1")).toEqual(["Детски събития в София"]);
  expect(textsOf(html, "h3")).toEqual(titles(1, 25));
  expect(html.match(/<li\b/g)).toHaveLength(25);
  expect(html).toMatch(/<time dateTime="2027-01-08T09:00:00Z">11:00<\/time>/);

  const sections = textsOf(html, "section");
  expect(sections).toHaveLength(2);
  expect(sections[0]).toMatch(/^Петък, 8 януари/);
  expect(sections[0]).toContain("Събитие 20");
  expect(sections[1]).toMatch(/^Събота, 9 януари/);
  expect(sections[1]).toContain("Събитие 21");

  expect(linksOf(html)).toEqual({ "Още събития": "/?page=2" });
  expect(html).not.toContain(ALL_SHOWN);

  expect(database.calls).toEqual([
    {
      path: "/rest/v1/rpc/upcoming_event_cards",
      body: { as_of: expect.any(String), page_size: 26, page_offset: 0 },
    },
  ]);
  const asOf = Date.parse(String(database.calls[0].body.as_of));
  expect(asOf).toBeGreaterThanOrEqual(before);
  expect(asOf).toBeLessThanOrEqual(Date.now());
}, 30_000);

test("the second page has the other cards and a link to the start", async () => {
  database.answerWithRows(rows(30));

  const { status, html } = await open("/?page=2");

  expect(status).toBe(200);
  expect(textsOf(html, "h3")).toEqual(titles(26, 30));
  expect(html).toContain(ALL_SHOWN);
  expect(linksOf(html)).toEqual({ "Към началото на списъка": "/" });
  expect(database.calls.map((call) => call.body)).toEqual([
    { as_of: expect.any(String), page_size: 26, page_offset: 25 },
  ]);
}, 30_000);

test("no heading level is skipped", async () => {
  database.answerWithRows(rows(30));

  const { html } = await open("/");

  const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
  expect(levels[0]).toBe(1);
  expect(levels).toContain(3);
  levels.slice(1).forEach((level, index) => {
    expect(level).toBeLessThanOrEqual(levels[index] + 1);
  });
}, 30_000);

test("exactly one page of cards says that these are all", async () => {
  database.answerWithRows(rows(25));

  const { html } = await open("/");

  expect(textsOf(html, "h3")).toHaveLength(25);
  expect(html).toContain(ALL_SHOWN);
  expect(linksOf(html)).toEqual({});
}, 30_000);

test("an empty list says that there are no upcoming events", async () => {
  const { status, html } = await open("/");

  expect(status).toBe(200);
  expect(html).toContain(NONE_UPCOMING);
  expect(html).not.toContain(ALL_SHOWN);
  expect(html).not.toContain(NO_MORE);
}, 30_000);

test("a page after the last one says so and links to the start", async () => {
  database.answerWithRows(rows(5));

  const { status, html } = await open("/?page=3");

  expect(status).toBe(200);
  expect(html).toContain(NO_MORE);
  expect(html).not.toContain(NONE_UPCOMING);
  expect(html).not.toContain(ALL_SHOWN);
  expect(linksOf(html)).toEqual({ "Към началото на списъка": "/" });
}, 30_000);

test("a day heading has the year only when it isn't this year", async () => {
  const thisYear = Number(
    new Date().toLocaleDateString("en", {
      timeZone: "Europe/Sofia",
      year: "numeric",
    }),
  );
  database.answerWithRows([
    row(1, `${thisYear}-12-25`),
    row(2, `${thisYear + 1}-01-06`),
  ]);

  const { html } = await open("/");

  const [current, next] = textsOf(html, "h2").slice(-2);
  expect(current).toMatch(/^[А-Я][а-я]+, 25 декември$/);
  expect(next).toMatch(
    new RegExp(`^[А-Я][а-я]+, 6 януари ${thisYear + 1} г\\.$`),
  );
}, 30_000);

test("a weekend day differs from other days only in style", async () => {
  database.answerWithRows([row(1, "2027-01-08"), row(1, "2027-01-09")]);

  const { html } = await open("/");

  const [friday, saturday] = html.match(/<section\b.*?<\/section>/gs)!;
  const headingClass = (section: string) =>
    section.match(/<h2[^>]* class="([^"]*)"/)?.[1];
  const withoutStyle = (section: string) =>
    section
      .replace(/ class="[^"]*"/g, "")
      .replace(/2027-01-0[89]/g, "DAY")
      .replace(/Петък, 8|Събота, 9/, "WEEKDAY");

  expect(headingClass(friday)).toBeDefined();
  expect(headingClass(saturday)).not.toBe(headingClass(friday));
  expect(withoutStyle(saturday)).toBe(withoutStyle(friday));
}, 30_000);

test.each([
  "",
  "0",
  "401",
  "1000",
  "-1",
  "1.5",
  "01",
  "+2",
  "1e2",
  "0x2",
  " 2",
  "2 ",
  "2\n",
  "٢",
  "abc",
])("page number %j is a 404 without asking the database", async (page) => {
  const { status, html } = await open(`/?page=${encodeURIComponent(page)}`);

  expect(status).toBe(404);
  expect(html).toContain("Страницата не е намерена");
  expect(database.calls).toEqual([]);
}, 30_000);

test("the last allowed page doesn't link to one that isn't allowed", async () => {
  database.answerWith((_request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(rows(26)));
  });

  const { status, html } = await open("/?page=400");

  expect(status).toBe(200);
  expect(textsOf(html, "h3")).toHaveLength(25);
  expect(linksOf(html)).toEqual({ "Към началото на списъка": "/" });
  expect(html).not.toContain(ALL_SHOWN);
}, 30_000);

function expectErrorPage({ status, html }: { status: number; html: string }) {
  expect(status).toBe(503);
  expect(html).toContain("Опитайте отново след малко.");
  expect(html).not.toContain(NONE_UPCOMING);
  expect(html).not.toContain(NO_MORE);
}

const failures = () =>
  logged.filter((message) => message.includes("event_list_failed"));

test("a database that can't be reached gives the error page", async () => {
  expectErrorPage(await database.whileUnreachable(() => open("/")));
  await expect.poll(failures, { timeout: 5_000 }).toHaveLength(1);
}, 30_000);

test.each([
  ["never replies", false],
  ["stops in the middle of its answer", true],
])("the page gives up after 3 seconds on a database that %s", async (_, starts) => {
  database.answerWith((_request, response) => {
    if (!starts) return;
    response.setHeader("Content-Type", "application/json");
    response.write("[");
  });
  const start = Date.now();

  const page = await open("/", { signal: AbortSignal.timeout(10_000) });

  expectErrorPage(page);
  expect(Date.now() - start).toBeGreaterThan(2_500);
  expect(Date.now() - start).toBeLessThan(5_000);
  await expect.poll(failures, { timeout: 5_000 }).toHaveLength(1);
}, 30_000);

test("an answer that isn't a list of cards gives the error page", async () => {
  database.answerWith((_request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.end("null");
  });

  expectErrorPage(await open("/"));
  await expect.poll(failures, { timeout: 5_000 }).toHaveLength(1);
}, 30_000);

test("a failure is logged once with its cause and the request ID", async () => {
  database.answerWith((_request, response) => {
    response.statusCode = 404;
    response.setHeader("Content-Type", "application/json");
    response.end(
      JSON.stringify({ code: "PGRST202", message: "Function not found" }),
    );
  });

  expectErrorPage(
    await open("/?page=2&from=private-address", {
      headers: { "cf-ray": "test-ray-2", "user-agent": "private-browser" },
    }),
  );

  await expect.poll(failures, { timeout: 5_000 }).toHaveLength(1);
  expect(failures()[0]).toContain(
    JSON.stringify({
      event: "event_list_failed",
      requestId: "test-ray-2",
      code: "PGRST202",
      reason: "Function not found",
    }),
  );
  expect(logged.join("\n")).not.toContain("private-");
}, 30_000);

test("a failure without a message still says what went wrong", async () => {
  database.answerWith((_request, response) => {
    response.statusCode = 500;
    response.setHeader("Content-Type", "application/json");
    response.end("{}");
  });

  expectErrorPage(await open("/", { headers: { "cf-ray": "test-ray-3" } }));

  await expect.poll(failures, { timeout: 5_000 }).toHaveLength(1);
  expect(failures()[0]).toContain(
    JSON.stringify({
      event: "event_list_failed",
      requestId: "test-ray-3",
      reason: "unexpected answer",
    }),
  );
}, 30_000);
