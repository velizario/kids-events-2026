import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

import { startApp } from "./app-server";
import type { EventRow } from "./stand-in-database";

let app: Awaited<ReturnType<typeof startApp>>;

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
  organiser_url: "https://organiser.example.test/",
  performances: [{ starts_at: START, ends_at: null }],
  last_performance: { starts_at: START, ends_at: null },
  checked_at: null,
};

beforeAll(async () => {
  app = await startApp({ isListed: true });
}, 60_000);
beforeEach(() => {
  app.reset();
  app.database.answerWithEvents([event]);
  app.database.answerWithRows([{ ...event, day: "2099-01-09" }]);
});
afterAll(async () => app?.stop());

async function open(path: string) {
  const response = await fetch(new URL(path, app.siteUrl));
  return {
    status: response.status,
    robots: response.headers.get("x-robots-tag"),
    referrer: response.headers.get("referrer-policy"),
    body: await response.text(),
  };
}

test("Event page: it may be listed, and others learn only the site", async () => {
  for (const path of ["/", EVENT, `${EVENT}?fbclid=x`, "/privacy"]) {
    expect(await open(path), path).toMatchObject({
      status: 200,
      robots: null,
      referrer: "strict-origin-when-cross-origin",
    });
  }
}, 60_000);

test("Private pages, Filtered list: they must not be listed", async () => {
  for (const [path, status] of [
    ["/?age=4", 200],
    ["/no-such-page", 404],
    [`${EVENT}/calendar.ics`, 404],
    ["/health", 200],
  ] as const) {
    expect(await open(path), path).toMatchObject({
      status,
      robots: "noindex, nofollow",
    });
  }
}, 60_000);

test("an event page that can't be loaded must not be listed", async () => {
  const { status, robots } = await app.database.whileUnreachable(() =>
    open(EVENT),
  );
  expect(status).toBe(503);
  expect(robots).toBe("noindex, nofollow");
});

const linkOf = (body: string) =>
  /<link rel="canonical" href="([^"]+)"/.exec(body)?.[1];

test("each public page names its one address", async () => {
  for (const [path, expected] of [
    ["/?fbclid=x", "/"],
    [`${EVENT}?utm_source=x`, EVENT],
    ["/privacy?x=1", "/privacy"],
    ["/submit-event", "/submit-event"],
    ["/terms", "/terms"],
  ]) {
    const { body } = await open(path);
    expect(linkOf(body), path).toBe(new URL(expected, app.siteUrl).href);
  }
  for (const path of ["/?age=4", "/no-such-page"]) {
    expect(linkOf((await open(path)).body), path).toBeUndefined();
  }
}, 60_000);

test("New event: the file for search engines names it and the public pages", async () => {
  const { status, body, robots } = await open("/sitemap.xml");
  expect(status).toBe(200);
  expect(robots).toBe("noindex, nofollow");
  const found = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
  expect(found).toEqual(
    ["/", "/submit-event", "/terms", "/privacy", EVENT].map(
      (path) => new URL(path, app.siteUrl).href,
    ),
  );
  expect(app.database.calls.at(-1)).toMatchObject({
    path: "/rest/v1/rpc/upcoming_event_ids",
  });
});

test("search engines are told where the file is, and forbidden nothing", async () => {
  const { status, body } = await open("/robots.txt");
  expect(status).toBe(200);
  expect(body).toBe(
    `User-agent: *\nAllow: /\n\nSitemap: ${new URL("/sitemap.xml", app.siteUrl)}\n`,
  );
});

test("Database can't be reached: a temporary error, not an empty file", async () => {
  const { status, body } = await app.database.whileUnreachable(() =>
    open("/sitemap.xml"),
  );
  expect(status).toBe(503);
  expect(body).not.toContain("urlset");
  expect(app.logged.join("\n")).toContain("sitemap_failed");
});

test("Harmful text: no script runs, and the data stays readable", async () => {
  const description = "</script><script>alert(1)</script>";
  app.database.answerWithEvents([{ ...event, description }]);
  const { body } = await open(EVENT);
  expect(body).not.toContain("<script>alert");
  const data = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(body)![1];
  expect(JSON.parse(data)).toMatchObject([
    {
      description,
      startDate: "2099-01-09T10:30:00+02:00",
      url: new URL(EVENT, app.siteUrl).href,
    },
  ]);
});
