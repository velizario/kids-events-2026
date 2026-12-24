import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

import { SOURCES } from "../collector/sources";
import { readSaved } from "./read-saved";

const SITE = "https://www.operasofia.bg";
const opera = SOURCES.find(({ name }) => name === "sofia-opera")!;

/** The pages have the opera's structure, with made-up shows. */
function savedPageAt(address: string): string {
  const { origin, pathname, search } = new URL(address);
  expect(origin).toBe(SITE);
  const month = /^\/calendar\/(\d{4}-\d{2})$/.exec(pathname)?.[1];
  const show = /^\/repertoire\/(\d+)$/.exec(pathname)?.[1];
  // Only this list has the performances for children.
  if (month) expect(search).toBe("?categories[]=5");
  const name = month ? `calendar-${month}` : `show-${show}`;
  return readFileSync(
    new URL(`sources/opera/${name}.html`, import.meta.url),
    "utf8",
  );
}

const read = (
  changed?: (html: string, url: string) => string,
  startedAt = "2026-12-01T05:17",
) =>
  readSaved(opera, savedPageAt, {
    months: [
      { year: 2026, month: 12 },
      { year: 2027, month: 1 },
      { year: 2027, month: 2 },
    ],
    startedAt,
    changed,
  });

/** Changes the page of January only. */
const inJanuary = (from: string | RegExp, to: string) =>
  read((html, url) =>
    url.includes("2027-01") ? html.replace(from, to) : html,
  );

test("takes the performances for children, one event for each hall", async () => {
  const { events } = await read();

  const flute = {
    title: "ПРИКАЗКА ЗА СИНЯТА ФЛЕЙТА",
    category: "concert",
    area: null,
    age_min: 3,
    description: null,
    organiser: "Софийска опера и балет",
    organiser_url: `${SITE}/repertoire/901`,
  };
  expect(events).toEqual([
    {
      ...flute,
      key: "901/камерна зала",
      venue: "Софийска опера и балет, Камерна зала",
      address: 'бул. "Княз Александър Дондуков" №30',
      performances: [
        "2026-12-20T11:00",
        "2026-12-27T11:00",
        "2026-12-27T16:00",
      ],
    },
    {
      ...flute,
      key: "901/голяма зрителна зала",
      venue: "Софийска опера и балет, Голяма зрителна зала",
      address: 'ул. „Врабча" №1',
      performances: ["2027-01-16T11:00"],
    },
    {
      ...flute,
      key: "902/камерна зала",
      title: "КОНЦЕРТ ЗА СЪННИ МЕЧЕТА",
      age_min: null,
      organiser_url: `${SITE}/repertoire/902`,
      venue: "Софийска опера и балет, Камерна зала",
      address: 'бул. "Княз Александър Дондуков" №30',
      performances: ["2027-01-16T17:00"],
    },
  ]);
});

test("asks for three months and once for each show", async () => {
  const { requested } = await read();

  expect(requested).toEqual([
    `${SITE}/calendar/2026-12?categories[]=5`,
    `${SITE}/calendar/2027-01?categories[]=5`,
    `${SITE}/calendar/2027-02?categories[]=5`,
    `${SITE}/repertoire/901`,
    `${SITE}/repertoire/902`,
    `${SITE}/repertoire/904`,
  ]);
});

test("Not for children, on tour, too old: skipped and named", async () => {
  const { log } = await read();

  expect(log.filter(({ message }) => message === "Skipped")).toEqual(
    [
      ["НОЩНАТА КРАЛИЦА", "no mark for children"],
      ["КОНЦЕРТ ЗА СЪННИ МЕЧЕТА", "not in Sofia"],
      ["ТАЙНАТА НА СТАРИЯ РОЯЛ", "from age 13"],
    ].map(([title, reason]) => ({
      message: "Skipped",
      title,
      reason,
      performances: 1,
    })),
  );
});

test("an entry whose hall is empty is skipped and named", async () => {
  const { events, log } = await inJanuary(" Голяма зрителна зала ", " ");

  expect(events.map(({ key }) => key)).toEqual([
    "901/камерна зала",
    "902/камерна зала",
  ]);
  expect(log).toContainEqual({
    message: "Skipped",
    title: "ПРИКАЗКА ЗА СИНЯТА ФЛЕЙТА",
    reason: "no hall",
    performances: 1,
  });
});

test("leaves out what has started, and doesn't read its show", async () => {
  const { events, requested } = await read(undefined, "2027-01-16T17:00");

  expect(events).toEqual([]);
  expect(requested.slice(3)).toEqual([`${SITE}/repertoire/904`]);
});

test("nothing about people or prices is taken", async () => {
  const { events } = await read();

  expect(JSON.stringify(events)).not.toMatch(/Измислен|€|Режисьор/);
});

describe("the age", () => {
  const ageOf = async (text: string) => {
    const { events } = await read((html, url) =>
      url.endsWith("/902")
        ? html.replace("Тиха музика за най-малките.", text)
        : html,
    );
    return events.find(({ key }) => key.startsWith("902/"))?.age_min;
  };

  test.each([
    ["Подходящо за деца над 3 годишна възраст!", 3],
    ["За малки и големи деца (над 4 години).", 4],
    ["За деца от 5 години", 5],
    ["За деца на възраст над 6 г.", 6],
    ["За&nbsp;деца над&nbsp;7 години", 7],
    // Said twice.
    ["За деца над 3 години. Да, за деца над 3 г.", 3],
    // Not about whom the show is for.
    ["Цени: за възрастен 8 €, деца над 3 години 5 €.", null],
    ["Билети за деца над 3 години: 5 €.", null],
    ["Деца над 7 години плащат пълен билет.", null],
    ["Вход свободен за деца от 2 години.", null],
    ["В спектакъла участват деца от 8 години.", null],
    ["Цени от 5 €. За деца над 4 години.", 4],
    // Not sure enough.
    ["За деца над 3 години. За деца над 5 години.", null],
    ["За деца от 0 до 3 г.", null],
    ["За деца до 3 години", null],
    ["Деца играят приказка на над 8 години", null],
    ["Сградата е на над 10 години.", null],
  ])("%s", async (text, age) => {
    expect(await ageOf(text)).toBe(age);
  });
});

describe("a page that looks different is an error", () => {
  test.each<[string, string | RegExp, string, RegExp]>([
    ["no list", "page-calendar__content-wrapper", "renamed", /0 lists/],
    [
      "another month",
      'data-content="2027-01"',
      'data-content="2027-02"',
      /shows "2027-02"/,
    ],
    ["not the list for children", "sob-button-active", "renamed", /filters/],
    ["a renamed day", 'class="section"', 'class="renamed"', /outside the days/],
    [
      "a wrong weekday",
      ">събота<",
      ">петък<",
      /unexpected date "16 януари петък/,
    ],
    [
      "another month's name",
      '"week">януари',
      '"week">юни',
      /unexpected date "16 юни/,
    ],
    ["an unexpected time", "> 11:00<", "> 11.00<", /unexpected date/],
    [
      "no title",
      /<h2 class="item__description__name">.*?<\/h2>/,
      "",
      /0 titles/,
    ],
    ["no place", "item__location__scene", "renamed", /0 halls/],
    [
      "a link elsewhere",
      `${SITE}/repertoire/901">`,
      'https://example.org/901">',
      /unexpected link/,
    ],
  ])("%s", async (_, from, to, message) => {
    await expect(inJanuary(from, to)).rejects.toThrow(message);
  });

  test("a show's page without its title", async () => {
    await expect(
      read((html) => html.replace('<h1 class="title">', "<h1>")),
    ).rejects.toThrow(/0 titles/);
  });
});
