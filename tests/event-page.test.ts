import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";

import { eventColour } from "../app/domain/list-colours";
import { startApp } from "./app-server";
import type { EventRow } from "./stand-in-database";

// Runs the real app against a stand-in database. The app uses the real clock,
// so the dates are in a year that is always written out.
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
const ADDRESS = `/events/${ID}`;
const NO_DATES = "Няма предстоящи дати.";
const ORGANISER_LINK = "Към сайта на организатора";
const DIRECTIONS_LINK = "Упътване";
const HOME_LINK = "Детски събития в София";
const LIST_LINK = "Към всички събития";
// Its whole name: the day and time are only for screen readers.
const CALENDAR_LINK = "В календара: Петък, 9 януари 2099 г., 10:30";
const CALENDAR_FILE = `${ADDRESS}/calendar.ics?start=2099-01-09T08%3A30%3A00Z`;

const complete: EventRow = {
  event_id: ID,
  title: "Приказка за снежното мече",
  category: "theatre",
  area: "Център",
  age_min: 3,
  age_max: 7,
  price_min: 8,
  price_max: 8,
  description: "Малко мече търси първия сняг.\nСпокоен спектакъл с музика.",
  venue: "Примерен куклен театър",
  address: "ул. „Примерна“ 1",
  organiser: "Трупа „Снежинка“",
  organiser_url: "https://example.org/meche?a=1",
  performances: [
    { starts_at: "2099-01-09T08:30:00Z", ends_at: "2099-01-09T09:15:00Z" },
  ],
  last_performance: {
    starts_at: "2099-01-09T08:30:00Z",
    ends_at: "2099-01-09T09:15:00Z",
  },
  checked_at: null,
};

const bare: EventRow = {
  ...complete,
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
};

/** What a browser without scripts gets, without React's text markers. */
async function open(address = ADDRESS, init?: RequestInit) {
  const response = await fetch(new URL(address, siteUrl), init);
  const sent = await response.text();
  const html = sent
    .replace(/<script\b.*?<\/script>/gs, "")
    .replaceAll("<!-- -->", "");
  return { status: response.status, sent, html };
}

async function openEvent(changes: Partial<EventRow> = {}) {
  database.answerWithEvents([{ ...complete, ...changes }]);
  return open();
}

const withoutTags = (html: string) => html.replace(/<[^>]*>/g, "");

function textsOf(html: string, tag: string): string[] {
  return [
    ...html.matchAll(new RegExp(`<${tag}\\b[^>]*>(.*?)</${tag}>`, "gs")),
  ].map((match) => withoutTags(match[1]));
}

const mainText = (html: string) => textsOf(html, "main")[0];

/** The address each link leads to, by the text of the link. */
function linksOf(html: string): Record<string, string> {
  return Object.fromEntries(
    [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gs)].map(
      ([, href, text]) => [withoutTags(text), href.replaceAll("&amp;", "&")],
    ),
  );
}

/** Each date heading with the lines of times beside it, in the page's order. */
function datesOf(html: string): [string, string[]][] {
  return [...html.matchAll(/<h3\b[^>]*>(.*?)<\/h3>\s*<ul\b[^>]*>(.*?)<\/ul>/gs)]
    .map(([, day, hours]) => [withoutTags(day), textsOf(hours, "p")]);
}

function previewOf(html: string): Record<string, string> {
  return Object.fromEntries(
    [
      ...html.matchAll(
        /<meta (?:name|property)="([^"]*)" content="([^"]*)"/g,
      ),
    ].map(([, name, content]) => [name, content]),
  );
}

test("a published event has a page with its title", async () => {
  const before = Date.now();

  const { status, html } = await openEvent();

  expect(status).toBe(200);
  expect(textsOf(html, "title")).toEqual([
    "Приказка за снежното мече | Детски събития в София",
  ]);
  expect(textsOf(html, "h1")).toEqual(["Приказка за снежното мече"]);

  expect(database.calls).toEqual([
    {
      path: "/rest/v1/rpc/event_details",
      body: { wanted_id: ID, as_of: expect.any(String) },
    },
  ]);
  const asOf = Date.parse(String(database.calls[0].body.as_of));
  expect(asOf).toBeGreaterThanOrEqual(before);
  expect(asOf).toBeLessThanOrEqual(Date.now());
}, 30_000);

test("a shared link has a preview with the title and description", async () => {
  const { html } = await openEvent();

  const title = "Приказка за снежното мече | Детски събития в София";
  expect(previewOf(html)).toMatchObject({
    description: complete.description,
    "og:title": title,
    "og:description": complete.description,
  });
}, 30_000);

test("the preview of an event without a description has its facts", async () => {
  const { html } = await openEvent({ description: null });

  const description =
    "Петък, 9 януари 2099 г., 10:30 · Примерен куклен театър · 3–7 г. · 8 €";
  expect(previewOf(html)).toMatchObject({
    description,
    "og:description": description,
  });
}, 30_000);

test("the preview of a past event without details is about the site", async () => {
  const { html } = await openEvent({ ...bare, performances: [] });

  expect(previewOf(html)).toMatchObject({
    description: "Събития за деца в София на едно място.",
  });
}, 30_000);

test("an unknown event is a 404", async () => {
  database.answerWithEvents([complete]);

  const { status, html } = await open(
    "/events/5eed0000-0000-4000-8000-000000000002",
  );

  expect(status).toBe(404);
  expect(html).toContain("Страницата не е намерена");
  expect(database.calls).toHaveLength(1);
  expect(logged.join("\n")).not.toContain("event_details_failed");
}, 30_000);

test.each(["1", "abc", ID.toUpperCase(), `${ID}%0A`, `${ID}0`])(
  "the invalid event ID %j is a 404 without asking the database",
  async (id) => {
    const { status, html } = await open(`/events/${id}`);

    expect(status).toBe(404);
    expect(html).toContain("Страницата не е намерена");
    expect(database.calls).toEqual([]);
  },
  30_000,
);

test("a complete event shows everything a parent needs", async () => {
  const { html } = await openEvent();

  const text = mainText(html);
  for (const detail of [
    "3–7 г.",
    "8 €",
    "Примерен куклен театър",
    "ул. „Примерна“ 1",
    "Център",
    "Малко мече търси първия сняг.\nСпокоен спектакъл с музика.",
    "Трупа „Снежинка“",
  ]) {
    expect(text).toContain(detail);
  }
  expect(text).not.toMatch(/не е посочен/);
  expect(text).not.toContain(NO_DATES);
  expect(html).toMatch(/<img [^>]*src="[^"]*\/theatre-[^"]*" alt=""/);
  expect(datesOf(html)).toEqual([
    ["Петък, 9 януари 2099 г.", ["10:30–11:15 ч."]],
  ]);
  expect(html).toContain('<time dateTime="2099-01-09T08:30:00Z">10:30</time>');
}, 30_000);

test("From the card to the page: the event keeps its drawing", async () => {
  const drawingsOf = (html: string) =>
    [...html.matchAll(/<img [^>]*src="([^"]*\.svg)"/g)].map(([, src]) => src);
  // Together they have all the drawings of the category.
  const ids = [1, 2, 3, 4, 5, 6].map((number) => ID.replace(/1$/, `${number}`));
  database.answerWithRows(
    ids.map((event_id) => ({ ...complete, event_id, day: "2099-01-09" })),
  );
  const onCards = drawingsOf((await open("/")).html);
  expect(new Set(onCards).size).toBe(3);

  for (const [index, event_id] of ids.entries()) {
    database.answerWithEvents([{ ...complete, event_id }]);
    const { html } = await open(`/events/${event_id}`);
    expect(drawingsOf(html), event_id).toEqual([onCards[index]]);
  }
}, 30_000);

test("the title is on a card in the event's colour", async () => {
  const ids = [1, 2, 3, 4].map((number) => ID.replace(/1$/, `${number}`));
  expect(new Set(ids.map(eventColour)).size).toBe(4);

  for (const event_id of ids) {
    database.answerWithEvents([{ ...complete, event_id }]);
    const { html } = await open(`/events/${event_id}`);
    const colours = [...html.matchAll(/\bbg-card-(\w+)/g)].map(([, name]) => name);
    expect(colours, event_id).toEqual([eventColour(event_id)]);
    expect(html.indexOf("bg-card-")).toBeLessThan(html.indexOf("<h1"));
  }
}, 30_000);

test("the description has a heading that is seen", async () => {
  const { html } = await openEvent();

  const [, style] = html.match(/<h2 class="([^"]*)">За събитието<\/h2>/) ?? [];
  expect(style).toBeDefined();
  expect(style).not.toContain("sr-only");
}, 30_000);

test("line breaks in the description are kept", async () => {
  const { html } = await openEvent();

  expect(html).toMatch(
    /<p class="[^"]*\bwhitespace-pre-line\b[^"]*">Малко мече[^<]*\nСпокоен/,
  );
}, 30_000);

test("page code in a description is shown as text", async () => {
  const code = "<script>alert(1)</script><b>Здравей</b>";

  const { sent, html } = await openEvent({ description: code });

  expect(sent).not.toContain("<script>alert(1)");
  expect(sent).not.toContain("<b>Здравей");
  expect(mainText(html)).toContain(
    "&lt;script&gt;alert(1)&lt;/script&gt;&lt;b&gt;Здравей&lt;/b&gt;",
  );
}, 30_000);

test("an event with only a title and a time names what is missing", async () => {
  database.answerWithEvents([bare]);

  const { status, html } = await open();

  expect(status).toBe(200);
  const text = mainText(html);
  for (const missing of [
    "възраст: не е посочена",
    "цена: не е посочена",
    "място: не е посочено",
    "адрес: не е посочен",
    "район: не е посочен",
    "описание: не е посочено",
    "организатор: не е посочен",
  ]) {
    expect(text.split(missing)).toHaveLength(2);
  }
  expect(linksOf(html)).toEqual({
    [HOME_LINK]: "/",
    [LIST_LINK]: "/",
    [CALENDAR_LINK]: CALENDAR_FILE,
  });
}, 30_000);

test("several days are shown in order, each with its times", async () => {
  const { html } = await openEvent({
    performances: [
      { starts_at: "2099-01-09T09:00:00Z", ends_at: null },
      { starts_at: "2099-01-09T14:00:00Z", ends_at: null },
      { starts_at: "2099-01-10T09:00:00Z", ends_at: null },
    ],
  });

  expect(datesOf(html)).toEqual([
    ["Петък, 9 януари 2099 г.", ["11:00 ч.", "16:00 ч."]],
    ["Събота, 10 януари 2099 г.", ["11:00 ч."]],
  ]);
}, 30_000);

/** One performance on each of so many days, from 9 January 2099. */
const onDays = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    starts_at: `2099-01-${String(9 + index).padStart(2, "0")}T09:00:00Z`,
    ends_at: null,
  }));

test.each([
  ["Six days", 6, "Покажете още 3 дни"],
  ["Four days", 4, "Покажете още 1 ден"],
])("%s: three are in view, and the rest is one step away", async (_, count, more) => {
  const { html } = await openEvent({ performances: onDays(count) });

  expect(datesOf(html)).toHaveLength(count);
  const [inView, folded] = html.split(/<details\b/);
  expect(datesOf(inView)).toHaveLength(3);
  expect(datesOf(folded.split("</details>")[0])).toHaveLength(count - 3);
  // Closed whenever the page is opened.
  expect(folded).not.toMatch(/^[^>]*\bopen\b(?!:)[^>]*>/);
  const [summary] = html.match(/<summary\b.*?<\/summary>/s)!;
  expect(textsOf(summary, "span")).toEqual([more, "Покажете по-малко дни"]);
}, 30_000);

test("Three days: all are in view and nothing offers more", async () => {
  const { html } = await openEvent({ performances: onDays(3) });

  expect(datesOf(html)).toHaveLength(3);
  expect(html).not.toContain("<details");
  expect(mainText(html)).not.toContain("Покажете още");
}, 30_000);

test("a performance just after midnight is under its day in Sofia", async () => {
  const { html } = await openEvent({
    performances: [{ starts_at: "2099-01-09T22:30:00Z", ends_at: null }],
  });

  expect(datesOf(html)).toEqual([
    ["Събота, 10 януари 2099 г.", ["00:30 ч."]],
  ]);
}, 30_000);

test("the day when the clocks change has the right time", async () => {
  const { html } = await openEvent({
    performances: [
      { starts_at: "2027-03-28T08:00:00Z", ends_at: "2027-03-28T09:00:00Z" },
    ],
  });

  const [[day, times]] = datesOf(html);
  expect(day).toMatch(/^Неделя, 28 март/);
  expect(times).toEqual(["11:00–12:00 ч."]);
}, 30_000);

test("an event that is over shows its last date", async () => {
  const { status, html } = await openEvent({
    performances: [],
    last_performance: {
      starts_at: "2020-12-25T09:00:00Z",
      ends_at: "2020-12-25T10:00:00Z",
    },
  });

  expect(status).toBe(200);
  expect(mainText(html)).toContain(NO_DATES);
  expect(mainText(html)).toContain("Последна дата");
  expect(datesOf(html)).toEqual([
    ["Петък, 25 декември 2020 г.", ["11:00–12:00 ч."]],
  ]);
  expect(html).not.toContain("calendar.ics");
}, 30_000);

test("an event that never had a date says that there are none", async () => {
  const { status, html } = await openEvent({
    performances: [],
    last_performance: null,
  });

  expect(status).toBe(200);
  expect(mainText(html)).toContain(NO_DATES);
  expect(mainText(html)).not.toContain("Последна дата");
  expect(datesOf(html)).toEqual([]);
}, 30_000);

test("a known organiser's link leads to their site", async () => {
  const { html } = await openEvent();

  expect(linksOf(html)[ORGANISER_LINK]).toBe("https://example.org/meche?a=1");
}, 30_000);

test("without an organiser's link there is only the name", async () => {
  const { html } = await openEvent({ organiser_url: null });

  expect(mainText(html)).toContain("Трупа „Снежинка“");
  expect(Object.keys(linksOf(html))).toEqual([
    HOME_LINK,
    LIST_LINK,
    CALENDAR_LINK,
    DIRECTIONS_LINK,
  ]);
}, 30_000);

test("a collected event says on which Sofia date it was last checked", async () => {
  // Half past midnight on 23 December in Sofia.
  const { html } = await openEvent({
    checked_at: "2020-12-22T22:30:00.123456+00:00",
  });

  expect(textsOf(html, "p")).toContain(
    "Последна проверка: 23 декември 2020 г.",
  );
}, 30_000);

test("an event that wasn't collected says nothing about a check", async () => {
  const { html } = await openEvent({ checked_at: null });

  expect(mainText(html)).not.toMatch(/проверка/i);
}, 30_000);

describe("an event that wasn't checked for long", () => {
  // Half past midnight on 19 December in Sofia.
  const old = "2020-12-18T22:30:00.123456+00:00";
  const unchecked = { checked_at: old, unchecked_since: old };
  const WARNING =
    "Не сме проверявали това събитие от 19 декември 2020 г. Може да е променено или отменено. Попитайте организатора, преди да тръгнете.";

  test("warns before the dates, and all else stays", async () => {
    const { status, html } = await openEvent(unchecked);

    expect(status).toBe(200);
    expect(textsOf(html, "p")).toContain(WARNING);
    const text = mainText(html);
    expect(text.indexOf(WARNING)).toBeGreaterThan(text.indexOf(complete.title));
    expect(text.indexOf(WARNING)).toBeLessThan(text.indexOf("Петък, 9 януари"));
    expect(linksOf(html)).toMatchObject({
      [ORGANISER_LINK]: complete.organiser_url,
      [CALENDAR_LINK]: CALENDAR_FILE,
    });
  }, 30_000);

  test("Checked yesterday: no warning", async () => {
    const { html } = await openEvent({ checked_at: old, unchecked_since: null });

    expect(mainText(html)).not.toContain("Не сме проверявали");
  }, 30_000);

  test("Event is over: no warning", async () => {
    const { html } = await openEvent({ ...unchecked, performances: [] });

    expect(mainText(html)).toContain("Последна проверка: 19 декември 2020 г.");
    expect(mainText(html)).not.toContain("Не сме проверявали");
  }, 30_000);
});

test("a known address has directions to it in Sofia", async () => {
  const { html } = await openEvent({ address: "ул. „Роза & Мак“ 1 #2" });

  const directions = new URL(linksOf(html)[DIRECTIONS_LINK]);
  expect(directions.origin + directions.pathname).toBe(
    "https://www.google.com/maps/dir/",
  );
  expect(Object.fromEntries(directions.searchParams)).toEqual({
    api: "1",
    destination: "ул. „Роза & Мак“ 1 #2, София",
  });
}, 30_000);

test("a place's name is shown exactly as it is stored", async () => {
  const styleOf = (html: string, text: string) =>
    html.match(new RegExp(`<p class="([^"]*)">${text}</p>`))?.[1];

  const { html: known } = await openEvent({ venue: "netUP клуб" });
  const { html: missing } = await openEvent({ venue: null });

  expect(styleOf(known, "netUP клуб")).toBe("font-bold");
  expect(styleOf(missing, "място: не е посочено")).toBe(
    "font-bold first-letter:uppercase",
  );
}, 30_000);

test("the address and the area each have a line of their own", async () => {
  const { html } = await openEvent();
  const { html: missing } = await openEvent({ address: null, area: null });

  expect(textsOf(html, "p")).toEqual(
    expect.arrayContaining(["ул. „Примерна“ 1", "Център"]),
  );
  expect(textsOf(missing, "p")).toEqual(
    expect.arrayContaining(["адрес: не е посочен", "район: не е посочен"]),
  );
}, 30_000);

test("a place without an address has no directions", async () => {
  const { html } = await openEvent({ address: null });

  expect(mainText(html)).toContain("Примерен куклен театър");
  expect(mainText(html)).toContain("адрес: не е посочен");
  expect(Object.keys(linksOf(html))).toEqual([
    HOME_LINK,
    LIST_LINK,
    CALENDAR_LINK,
    ORGANISER_LINK,
  ]);
}, 30_000);

/** Each calendar link's address, visible text and whole name, in order. */
function calendarLinksOf(html: string) {
  return [
    ...html.matchAll(
      /<a [^>]*href="([^"]*calendar\.ics[^"]*)"[^>]*>(.*?)<\/a>/gs,
    ),
  ].map(([, href, inside]) => ({
    href,
    seen: withoutTags(
      inside.replace(/<span class="sr-only">.*?<\/span>/gs, ""),
    ),
    name: withoutTags(inside),
  }));
}

test("links of several dates and times can be told apart", async () => {
  const { html } = await openEvent({
    performances: [
      { starts_at: "2099-01-09T09:00:00Z", ends_at: null },
      { starts_at: "2099-01-09T14:00:00Z", ends_at: null },
      { starts_at: "2099-01-10T09:00:00Z", ends_at: null },
    ],
  });

  expect(calendarLinksOf(html)).toEqual([
    {
      href: `${ADDRESS}/calendar.ics?start=2099-01-09T09%3A00%3A00Z`,
      seen: "В календара",
      name: "В календара: Петък, 9 януари 2099 г., 11:00",
    },
    {
      href: `${ADDRESS}/calendar.ics?start=2099-01-09T14%3A00%3A00Z`,
      seen: "В календара",
      name: "В календара: Петък, 9 януари 2099 г., 16:00",
    },
    {
      href: `${ADDRESS}/calendar.ics?start=2099-01-10T09%3A00%3A00Z`,
      seen: "В календара",
      name: "В календара: Събота, 10 януари 2099 г., 11:00",
    },
  ]);
}, 30_000);

test("without scripts the page has everything and no button", async () => {
  const { status, html } = await openEvent();

  expect(status).toBe(200);
  const text = mainText(html);
  for (const detail of [
    "Приказка за снежното мече",
    "3–7 г.",
    "8 €",
    "Примерен куклен театър",
    "ул. „Примерна“ 1",
    "Център",
    "Малко мече търси първия сняг.",
    "Трупа „Снежинка“",
  ]) {
    expect(text).toContain(detail);
  }
  expect(datesOf(html)).toEqual([
    ["Петък, 9 януари 2099 г.", ["10:30–11:15 ч."]],
  ]);
  const links = linksOf(html);
  expect(Object.keys(links)).toEqual([
    HOME_LINK,
    LIST_LINK,
    CALENDAR_LINK,
    DIRECTIONS_LINK,
    ORGANISER_LINK,
  ]);
  expect(links[LIST_LINK]).toBe("/");
  expect(links[DIRECTIONS_LINK]).toContain("https://www.google.com/maps/dir/");
  expect(links[ORGANISER_LINK]).toBe("https://example.org/meche?a=1");
  expect(html).not.toContain("<button");

  const file = await open(links[CALENDAR_LINK]);
  expect(file.status).toBe(200);
  expect(file.sent).toContain("BEGIN:VEVENT");
}, 30_000);

test("no heading level is skipped", async () => {
  const { html } = await openEvent();

  const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
  expect(levels.filter((level) => level === 1)).toHaveLength(1);
  expect(levels[0]).toBe(1);
  expect(levels).toContain(3);
  levels.slice(1).forEach((level, index) => {
    expect(level).toBeLessThanOrEqual(levels[index] + 1);
  });
}, 30_000);

function expectErrorPage({ status, html }: { status: number; html: string }) {
  expect(status).toBe(503);
  expect(html).toContain("Опитайте отново след малко.");
  expect(html).not.toContain("Страницата не е намерена");
}

const failures = () =>
  logged.filter((message) => message.includes("event_details_failed"));

test("a database that can't be reached gives the error page", async () => {
  database.answerWithEvents([complete]);

  expectErrorPage(await database.whileUnreachable(() => open()));
  await expect.poll(failures, { timeout: 5_000 }).toHaveLength(1);
}, 30_000);

test("the page gives up after 3 seconds on a database that never replies", async () => {
  database.answerWith(() => {});
  const start = Date.now();

  const page = await open(ADDRESS, { signal: AbortSignal.timeout(10_000) });

  expectErrorPage(page);
  expect(Date.now() - start).toBeGreaterThan(2_500);
  expect(Date.now() - start).toBeLessThan(5_000);
  await expect.poll(failures, { timeout: 5_000 }).toHaveLength(1);
}, 30_000);

test("an answer that isn't a list gives the error page", async () => {
  database.answerWith((_request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.end("null");
  });

  expectErrorPage(await open());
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
    await open(`${ADDRESS}?from=private-address`, {
      headers: { "cf-ray": "test-ray-4", "user-agent": "private-browser" },
    }),
  );

  await expect.poll(failures, { timeout: 5_000 }).toHaveLength(1);
  expect(failures()[0]).toContain(
    JSON.stringify({
      event: "event_details_failed",
      requestId: "test-ray-4",
      code: "PGRST202",
      reason: "Function not found",
    }),
  );
  expect(logged.join("\n")).not.toContain("private-");
}, 30_000);

describe("a cancelled event", () => {
  const CANCELLED = "Събитието е отменено.";

  test("Parent opens a saved link: it says so first, and keeps the dates", async () => {
    database.answerWithEvents([{ ...complete, is_cancelled: true }]);
    const { status, sent, html } = await open();

    expect(status).toBe(200);
    expect(sent).toContain(
      "<title>Отменено: Приказка за снежното мече | ",
    );
    expect(sent).toMatch(/og:title" content="Отменено: Приказка/);
    expect(html.indexOf(CANCELLED)).toBeGreaterThan(-1);
    expect(html.indexOf(CANCELLED)).toBeLessThan(html.indexOf("<h1"));
    expect(mainText(html)).toContain("9 януари 2099");
    expect(html).toContain(ORGANISER_LINK);
    expect(html).not.toContain("calendar.ics");
  });

  test("any other event doesn't say it", async () => {
    database.answerWithEvents([complete]);
    expect((await open()).html).not.toContain(CANCELLED);
  });
});
