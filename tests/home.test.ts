import { parse } from "node-html-parser";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";

import { AREA_NAMES } from "../app/domain/event-filters";
import { sofiaDay } from "../app/domain/event-details";
import { formatDay } from "../app/texts/bg";

import { startApp } from "./app-server";
import type { CardRow } from "./stand-in-database";

// Runs the real app against a stand-in database. The app uses the real clock,
// so dates that depend on the current year are worked out from it.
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

/** The shortcuts, and the links at the foot of the page. */
const ALWAYS = {
  "Събота и неделя": "/?day=6&amp;day=7",
  Безплатни: "/?price=free",
  Сутрин: "/?time=morning",
  "Условия за ползване": "/terms",
  "Лични данни": "/privacy",
};

/** What `linksOf` finds on the cards with these numbers. */
const cardLinks = (from: number, to: number) =>
  Object.fromEntries(
    titles(from, to).map((title, i) => [
      title,
      `/events/${row(from + i, "2027-01-08").event_id}`,
    ]),
  );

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

  expect(linksOf(html)).toEqual({
    ...ALWAYS,
    ...cardLinks(1, 25),
    "Изпратете събитие": "/submit-event",
    "Още събития": "/?page=2",
  });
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
  expect(linksOf(html)).toEqual({
    ...ALWAYS,
    ...cardLinks(26, 30),
    "Изпратете събитие": "/submit-event",
    "Към началото на списъка": "/",
  });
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
  expect(linksOf(html)).toEqual({
    ...ALWAYS,
    ...cardLinks(1, 25),
    "Изпратете събитие": "/submit-event",
  });
}, 30_000);

test("an empty list says that there are no upcoming events", async () => {
  const { status, html } = await open("/");

  expect(status).toBe(200);
  expect(html).toContain(NONE_UPCOMING);
  expect(html).not.toContain(ALL_SHOWN);
  expect(html).not.toContain(NO_MORE);
}, 30_000);

test.each([
  ["with events", "/", 30],
  ["without events", "/", 0],
  ["on a later page", "/?page=2", 30],
  ["with filters", "/?age=5", 3],
  ["with filters that nothing fits", "/?age=5", 0],
])("a link to the form for sending an event, %s", async (_, address, count) => {
  database.answerWithRows(rows(count));

  const { html } = await open(address);

  const href = linksOf(html)["Изпратете събитие"];
  expect(href).toBe("/submit-event");
  expect(html.indexOf(`href="${href}"`)).toBeLessThan(html.indexOf("<details"));
  const form = await open(href);
  expect(form.status).toBe(200);
  expect(textsOf(form.html, "h1")).toEqual(["Изпратете събитие"]);
}, 30_000);

test.each([
  ["with events", "/", 30],
  ["No events", "/", 0],
  ["on a later page", "/?page=2", 30],
  ["with filters", "/?age=5", 3],
  ["No events, with filters", "/?age=5", 0],
])("the page opens with what it is for, %s", async (_, address, count) => {
  database.answerWithRows(rows(count));

  const { html } = await open(address);

  const page = parse(html);
  const opening = page.querySelector("header")!;
  expect(opening.querySelector("h1")!.text).toBe("Детски събития в София");
  expect(opening.querySelectorAll("p").map(({ text }) => text)).toEqual([
    "Къде с децата?",
  ]);
  // Decoration, and there at once.
  const [scene, ...others] = opening.querySelectorAll("img");
  expect(others).toEqual([]);
  expect(scene.getAttribute("alt")).toBe("");
  expect(scene.hasAttribute("loading")).toBe(false);
  expect(html.indexOf("</header>")).toBeLessThan(html.indexOf("<main"));
  expect(
    page.querySelectorAll("footer a").map((link) => link.getAttribute("href")),
  ).toEqual(["/terms", "/privacy"]);
}, 30_000);

test("the error page has the small header, not the opening", async () => {
  const { html } = await open("/?page=0");

  expect(textsOf(html, "header")).toEqual(["Детски събития в София"]);
  expect(html).not.toContain("Къде с децата?");
}, 30_000);

test("a page after the last one says so and links to the start", async () => {
  database.answerWithRows(rows(5));

  const { status, html } = await open("/?page=3");

  expect(status).toBe(200);
  expect(html).toContain(NO_MORE);
  expect(html).not.toContain(NONE_UPCOMING);
  expect(html).not.toContain(ALL_SHOWN);
  expect(linksOf(html)).toEqual({
    ...ALWAYS,
    "Изпратете събитие": "/submit-event",
    "Към началото на списъка": "/",
  });
}, 30_000);

test("only a card that wasn't checked for long says so", async () => {
  database.answerWithRows([
    row(1, "2027-01-08"),
    // Half past midnight on 5 January in Sofia.
    { ...row(2, "2027-01-08"), unchecked_since: "2027-01-04T22:30:00+00:00" },
    { ...row(3, "2027-01-08"), unchecked_since: null },
  ]);

  const { html } = await open("/");

  const [first, second, third] = textsOf(html, "article");
  expect(second).toContain("Не е проверявано от 5 януари");
  expect(first).not.toContain("проверявано");
  expect(third).not.toContain("проверявано");
  // The card's link keeps its name.
  expect(linksOf(html)).toMatchObject(cardLinks(1, 3));
});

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

test("Day this year, Day next year: the heading is a calendar page", async () => {
  const asOf = new Date().toISOString();
  const thisYear = Number(sofiaDay(asOf).slice(0, 4));
  const days = [`${thisYear}-12-25`, `${thisYear + 1}-01-06`];
  database.answerWithRows(days.map((day, i) => row(i + 1, day)));

  const { html } = await open("/");

  const headings = parse(html).querySelectorAll("section > h2");
  const [current, next] = headings.map((heading) =>
    heading.childNodes.map((part) => part.textContent.replace(/[, ]+$/, "")),
  );
  const weekdays = days.map((day) => formatDay(day, asOf).split(",")[0]);
  expect(current).toEqual([weekdays[0], "25", "декември"]);
  expect(next).toEqual([weekdays[1], "6", "януари", `${thisYear + 1} г.`]);
  expect(headings.map((heading) => heading.textContent)).toEqual(
    days.map((day) => formatDay(day, asOf)),
  );
}, 30_000);

test("Two days: an event has the same drawing on each of its cards", async () => {
  const numbers = [1, 2, 3, 4, 5, 6];
  database.answerWithRows([
    ...numbers.map((number) => row(number, "2027-01-08")),
    ...numbers.map((number) => row(number, "2027-01-09")),
  ]);

  const { html } = await open("/");

  const drawings = parse(html)
    .querySelectorAll("article img")
    .map((drawing) => drawing.getAttribute("src"));
  expect(drawings).toHaveLength(12);
  expect(drawings.slice(6)).toEqual(drawings.slice(0, 6));
  expect(new Set(drawings).size).toBe(3);
});

test("a weekend day differs from other days only in style", async () => {
  database.answerWithRows([row(1, "2027-01-08"), row(1, "2027-01-09")]);

  const { html } = await open("/");

  const [friday, saturday] = html.match(/<section\b.*?<\/section>/gs)!;
  /** A weekday with another date than its own stays, and so do the others'. */
  const withoutStyle = (section: string, weekday: string, date: number) =>
    section
      .replace(/ class="[^"]*"/g, "")
      .replaceAll(`2027-01-0${date}`, "DAY")
      // Each is in an element of its own.
      .replace(`>${weekday}<`, ">WEEKDAY<")
      .replace(new RegExp(`>${date}(?=[ <])`), ">DATE");

  expect(withoutStyle(saturday, "Събота", 9)).toBe(
    withoutStyle(friday, "Петък", 8),
  );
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
  expect(linksOf(html)).toEqual({
    ...ALWAYS,
    ...cardLinks(1, 25),
    "Изпратете събитие": "/submit-event",
    "Към началото на списъка": "/",
  });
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

describe("with filters", () => {
  const ALL_FILTERS =
    "day=6&day=7&time=morning&age=5&category=workshop&area=lozenets&price=10";
  const NONE_FOUND = "Няма събития за избраните филтри.";
  const NONE_CERTAIN =
    "Няма събития, които със сигурност отговарят на избора ви.";
  const MAYBE = "Може би подходящи";
  const unsure = (card: CardRow) => ({ ...card, is_match: false });

  test("the database is asked for what was chosen", async () => {
    await open(`/?${ALL_FILTERS}&page=2`);
    await open("/?price=free&age=&area=");

    const asked = { as_of: expect.any(String), page_size: 26 };
    expect(database.calls.map((call) => call.body)).toEqual([
      {
        ...asked,
        page_offset: 25,
        on_weekdays: [6, 7],
        at_times: ["morning"],
        for_age: 5,
        in_categories: ["workshop"],
        in_area: "Лозенец",
        price_limit: 10,
      },
      { ...asked, page_offset: 0, price_limit: 0 },
    ]);
  }, 30_000);

  test.each(["day=8", "age=13", "age=5a", "age=5&age=6", "time=night", "category=x", "area=x", "price=15"])(
    "%s is a 404 without asking the database",
    async (query) => {
      expect((await open(`/?${query}`)).status).toBe(404);
      expect(database.calls).toEqual([]);
    },
    30_000,
  );

  test("the link to the next page keeps them", async () => {
    database.answerWithRows(rows(30));

    const { html } = await open(`/?price=10&${ALL_FILTERS.replace("&price=10", "")}`);

    expect(linksOf(html)["Още събития"]?.replaceAll("&amp;", "&")).toBe(
      `/?${ALL_FILTERS}&page=2`,
    );
  }, 30_000);

  test("so does the link to the start of the list", async () => {
    database.answerWithRows(rows(30));

    const { html } = await open("/?age=5&page=2");

    expect(linksOf(html)["Към началото на списъка"]).toBe("/?age=5");
  }, 30_000);

  test("events that may not match have a part of their own", async () => {
    database.answerWithRows([
      row(1, "2027-01-08"),
      unsure(row(2, "2027-01-08")),
      unsure(row(3, "2027-01-09")),
    ]);

    const { html } = await open("/?age=5");

    expect(textsOf(html, "h2").slice(-4)).toEqual([
      expect.stringContaining("Петък, 8 януари"),
      MAYBE,
      expect.stringContaining("Петък, 8 януари"),
      expect.stringContaining("Събота, 9 януари"),
    ]);
    expect(textsOf(html, "h3")).toEqual(titles(1, 3));
    expect(html.indexOf(MAYBE)).toBeGreaterThan(html.indexOf("Събитие 1<"));
    expect(html.indexOf(MAYBE)).toBeLessThan(html.indexOf("Събитие 2<"));
    expect(html).toContain(
      "При тези събития не е посочено всичко, което избрахте.",
    );
    expect(html).not.toContain(NONE_CERTAIN);
    const ids = [...html.matchAll(/ id="([^"]*)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
  }, 30_000);

  test("the page says when no event is certain to match", async () => {
    database.answerWithRows([unsure(row(1, "2027-01-08"))]);

    const { html } = await open("/?area=lozenets");

    expect(html).toContain(NONE_CERTAIN);
    expect(html.indexOf(MAYBE)).toBeGreaterThan(html.indexOf(NONE_CERTAIN));
    expect(textsOf(html, "h3")).toEqual(titles(1, 1));
  }, 30_000);

  test("a later page doesn't claim that no event is certain", async () => {
    database.answerWithRows([
      ...rows(25),
      unsure(row(26, "2027-01-08")),
    ]);

    const { html } = await open("/?age=5&page=2");

    expect(html).toContain(MAYBE);
    expect(html).not.toContain(NONE_CERTAIN);
  }, 30_000);

  test("nothing found isn't the same as no upcoming events", async () => {
    const { status, html } = await open("/?age=5");

    expect(status).toBe(200);
    expect(html).toContain(NONE_FOUND);
    expect(html).not.toContain(NONE_UPCOMING);
    expect(html).not.toContain(MAYBE);
  }, 30_000);

  test("a failure gives the error page, and the log has no filters", async () => {
    const page = await database.whileUnreachable(() =>
      open("/?age=7&area=lozenets"),
    );

    expectErrorPage(page);
    expect(page.html).not.toContain(NONE_FOUND);
    await expect.poll(failures, { timeout: 5_000 }).toHaveLength(1);
    expect(logged.join("\n")).not.toMatch(/lozenets|Лозенец|age=/);
  }, 30_000);

  /** The panel's groups with the names of their choices. */
  function choicesOf(html: string) {
    const page = parse(html);
    const groups = [...page.querySelectorAll("form fieldset")].map((group) => [
      group.querySelector("legend")!.text,
      group.querySelectorAll("label").map((label) => label.text),
    ]);
    const lists = page.querySelectorAll("form select").map((list) => [
      page.querySelector(`label[for="${list.id}"]`)!.text,
      list.querySelectorAll("option").map((option) => option.text),
    ]);
    return Object.fromEntries([...groups, ...lists]) as Record<string, string[]>;
  }

  /** The names and values that the panel would send now. */
  function chosenIn(html: string) {
    const form = parse(html).querySelector("form")!;
    return [
      ...form
        .querySelectorAll("input[checked]")
        .map((box) => [box.getAttribute("name"), box.getAttribute("value")]),
      ...form
        .querySelectorAll("select")
        .map((list) => [
          list.getAttribute("name"),
          list.querySelector("option[selected]")?.getAttribute("value") ?? "",
        ])
        .filter(([, value]) => value !== ""),
    ].map(([name, value]) => `${name}=${value}`);
  }

  test("the closed panel offers every choice by name", async () => {
    const { html } = await open("/");

    const panel = parse(html).querySelector("details")!;
    expect(panel.hasAttribute("open")).toBe(false);
    expect(panel.querySelector("summary")!.text).toBe("Филтри");
    const form = panel.querySelector("form")!;
    expect(form.getAttribute("action")).toBe("/");
    expect(form.getAttribute("method")).toBe("get");
    expect(form.querySelector("button")!.text).toBe("Покажете събитията");
    expect(choicesOf(html)).toEqual({
      Ден: [
        "Понеделник",
        "Вторник",
        "Сряда",
        "Четвъртък",
        "Петък",
        "Събота",
        "Неделя",
      ],
      "Начален час": [
        "Сутрин (до 12 ч.)",
        "Следобед (12–17 ч.)",
        "Вечер (от 17 ч.)",
      ],
      Вид: [
        "Театър",
        "Работилница",
        "Концерт",
        "Музей",
        "Фестивал",
        "Спорт",
        "Друго",
      ],
      "Възраст на детето": [
        "Всички",
        "Под 1 г.",
        ...Array.from({ length: 12 }, (_, index) => `${index + 1} г.`),
      ],
      Район: ["Всички", ...Object.values(AREA_NAMES)],
      Цена: ["Всички", "Безплатно", "До 10 €", "До 20 €"],
    });
  }, 30_000);

  test("without a choice nothing is named or can be cleared", async () => {
    database.answerWithRows(rows(1));
    await open("/?age=5");

    // A later visit to the page's own address.
    const { html } = await open("/");

    expect(chosenIn(html)).toEqual([]);
    expect(html).not.toContain("Избрани филтри");
    expect(html).not.toContain("Изчистете филтрите");
  }, 30_000);

  test("the chosen filters are named and chosen in the panel", async () => {
    database.answerWithRows(rows(1));

    const { html } = await open(`/?${ALL_FILTERS}`);

    expect(html).toContain(
      "Избрани филтри: събота, неделя, сутрин, работилница, дете на 5 г., Лозенец, до 10 €",
    );
    expect(html.indexOf("Избрани филтри")).toBeGreaterThan(
      html.indexOf("</details>"),
    );
    expect(chosenIn(html).sort()).toEqual(ALL_FILTERS.split("&").sort());
    expect(linksOf(html)["Изчистете филтрите"]).toBe("/");
  }, 30_000);

  const SHORTCUTS = ["Събота и неделя", "Безплатни", "Сутрин"];

  /** The shortcuts as they are in the page, by their text. */
  function shortcutsIn(html: string) {
    const links = parse(html).querySelectorAll("main a");
    return SHORTCUTS.map((name) => links.find(({ text }) => text === name)!);
  }

  test.each([
    ["with events", "/", 30],
    ["on a later page", "/?page=2", 30],
    ["No events", "/", 0],
    ["when nothing fits", "/?area=lozenets&age=5", 0],
  ])("three shortcuts follow the filters, %s", async (_, address, count) => {
    database.answerWithRows(rows(count));

    const { html } = await open(address);

    const links = shortcutsIn(html);
    expect(links.map((link) => link?.getAttribute("href"))).toEqual([
      "/?day=6&day=7",
      "/?price=free",
      "/?time=morning",
    ]);
    const places = SHORTCUTS.map((name) => html.indexOf(`${name}</a>`));
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(places[0]).toBeGreaterThan(html.indexOf("</details>"));
    expect(
      links.filter((link) => link.hasAttribute("aria-current")),
    ).toEqual([]);
  }, 30_000);

  test.each([
    ["Weekend", "Събота и неделя", { on_weekdays: [6, 7] }, "събота, неделя"],
    ["Free events", "Безплатни", { price_limit: 0 }, "безплатно"],
    ["Other filters were chosen", "Сутрин", { at_times: ["morning"] }, "сутрин"],
  ])("%s: „%s“ chooses exactly that", async (_, name, asked, named) => {
    const before = await open("/?age=5&category=theatre&page=2");
    const place = SHORTCUTS.indexOf(name);
    const address = shortcutsIn(before.html)[place].getAttribute("href")!;
    database.answerWithRows([
      row(1, "2027-01-09"),
      unsure(row(2, "2027-01-09")),
    ]);

    const { html } = await open(address);

    expect(database.calls.at(-1)!.body).toEqual({
      as_of: expect.any(String),
      page_size: 26,
      page_offset: 0,
      ...asked,
    });
    expect(textsOf(html, "p")).toContain(`Избрани филтри: ${named}`);
    expect(html.indexOf(MAYBE)).toBeGreaterThan(html.indexOf("Събитие 1<"));
    expect(html.indexOf(MAYBE)).toBeLessThan(html.indexOf("Събитие 2<"));

    // Marked for screen readers, and with a tick that they don't hear.
    const links = shortcutsIn(html);
    expect(links.map((link) => link.getAttribute("aria-current"))).toEqual(
      SHORTCUTS.map((shortcut) => (shortcut === name ? "true" : undefined)),
    );
    expect(links.map((link) => link.querySelectorAll("svg").length)).toEqual(
      SHORTCUTS.map((shortcut) => (shortcut === name ? 1 : 0)),
    );
    const tick = links[place].querySelector("svg")!;
    expect(tick.getAttribute("aria-hidden")).toBe("true");
  }, 30_000);

  test("One more filter: no shortcut is marked", async () => {
    const { html } = await open("/?day=6&day=7&age=5");

    const links = shortcutsIn(html);
    expect(links).toHaveLength(3);
    for (const link of links) {
      expect(link.hasAttribute("aria-current")).toBe(false);
      expect(link.querySelector("svg")).toBeNull();
    }
  }, 30_000);

  test("the youngest age and a free event are named too", async () => {
    const { html } = await open("/?age=0&price=free");

    expect(html).toContain("Избрани филтри: дете под 1 г., безплатно");
    expect(html).toContain(NONE_FOUND);
    expect(linksOf(html)["Изчистете филтрите"]).toBe("/");
  }, 30_000);
});
