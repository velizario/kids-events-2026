import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

import { SOURCES } from "../collector/sources";
import { readSaved } from "./read-saved";

const SITE = "https://sofiatheatre.eu";
const theatre = SOURCES.find(({ name }) => name === "sofia-theatre")!;

const BUTTON = `${SITE}/repertoires/201/pateshestvieto-na-kopcheto`;
const AUNT = `${SITE}/repertoires/202/leleto-ot-burkana`;

/** The pages have the theatre's structure, with made-up shows. */
function savedPageAt(address: string): string {
  const { origin, pathname } = new URL(address);
  expect(origin).toBe(SITE);
  const show = /^\/repertoires\/(\d+)\/[a-z-]+$/.exec(pathname)?.[1];
  if (!show) expect(pathname).toBe("/repertoires/kids");
  return readFileSync(
    new URL(
      `sources/theatre-sofia/${show ? `show-${show}` : "kids"}.html`,
      import.meta.url,
    ),
    "utf8",
  );
}

const read = (
  changed?: (html: string, url: string) => string,
  startedAt = "2026-12-21T05:17",
) =>
  readSaved(theatre, savedPageAt, {
    months: [
      { year: 2026, month: 12 },
      { year: 2027, month: 1 },
      { year: 2027, month: 2 },
    ],
    startedAt,
    changed,
  });

const onPage = (page: string, from: string | RegExp, to: string) =>
  read((html, url) => (url.includes(page) ? html.replace(from, to) : html));

test("takes the shows for children, one event for each stage", async () => {
  const { events } = await read();

  const button = {
    title: "Пътешествието на копчето",
    category: "theatre",
    area: null,
    age_min: 4,
    description: null,
    address: "бул. „Янко Сакъзов“ 23А",
    organiser: "Театър „София“",
    organiser_url: BUTTON,
  };
  expect(events).toEqual([
    {
      ...button,
      key: "201/голяма сцена",
      venue: "Театър „София“, Голяма сцена",
      // The years follow from the months that are collected.
      performances: [
        "2026-12-27T11:00",
        "2027-01-17T11:00",
        "2027-02-07T11:00",
      ],
    },
    {
      ...button,
      key: "201/камерна сцена",
      venue: "Театър „София“, Камерна сцена",
      performances: ["2027-01-23T17:30"],
    },
    {
      ...button,
      key: "202/голяма сцена",
      title: "Лелята от буркана",
      age_min: null,
      venue: "Театър „София“, Голяма сцена",
      organiser_url: AUNT,
      performances: ["2027-01-16T11:00"],
    },
  ]);
});

test("asks for the children's repertoire and once for each show in it", async () => {
  const { requested } = await read();

  expect(requested).toEqual([
    `${SITE}/repertoires/kids`,
    BUTTON,
    AUNT,
    `${SITE}/repertoires/203/spektakal-bez-dati`,
    expect.stringMatching(/\/repertoires\/204\//),
  ]);
});

test("Another stage, too old: skipped and named", async () => {
  const { log } = await read();

  expect(log.filter(({ message }) => message === "Skipped")).toEqual(
    [
      ["Лелята от буркана", "on another stage"],
      ["За големи ученици", "from age 14"],
    ].map(([title, reason]) => ({
      message: "Skipped",
      title,
      reason,
      performances: 1,
    })),
  );
});

test("nothing about people is taken", async () => {
  const { events } = await read();

  expect(JSON.stringify(events)).not.toMatch(/измислен/i);
});

describe("a page that looks different is an error", () => {
  test.each<[string, string, string | RegExp, string, RegExp]>([
    [
      "another list",
      "/kids",
      "kids-index-background-image",
      "renamed",
      /0 pages for children/,
    ],
    ["an empty list", "/kids", /box-mobile-repertoire/g, "renamed", /no shows/],
    ["a show without a title", "/kids", /<h5.*?<\/h5>/, "", /0 titles/],
    ["an empty title", "/kids", />Лелята от буркана</, "><", /no title/],
    [
      "a link elsewhere",
      "/kids",
      /href="[^"]*201\/pateshestvieto-na-kopcheto"> </,
      'href="https://example.org/201/a"> <',
      /unexpected link/,
    ],
    [
      "a show's page in another form",
      "/201/",
      /repertoire-info/g,
      "renamed",
      /0 parts about the show/,
    ],
    [
      "a wrong weekday",
      "/201/",
      "> неделя <",
      "> събота <",
      /unexpected date "20 Декември събота 11:00"/,
    ],
    ["an unexpected time", "/201/", " 17:30 ", " 17.30 ", /unexpected date/],
    [
      "dates without a month",
      "/202/",
      "Януари</h2>",
      "Скоро</h2>",
      /before any month/,
    ],
    [
      "a date in another form",
      "/202/",
      'repertoire-date"',
      'renamed"',
      /0 days/,
    ],
  ])("%s", async (_, page, from, to, message) => {
    await expect(onPage(page, from, to)).rejects.toThrow(message);
  });
});
