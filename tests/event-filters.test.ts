import { describe, expect, test } from "vitest";

import {
  AREA_NAMES,
  chosenShortcut,
  filterQuery,
  listHref,
  NO_FILTERS,
  parseFilters,
  SHORTCUTS,
} from "../app/domain/event-filters";

const parse = (query: string) => parseFilters(new URLSearchParams(query));

const EVERYTHING =
  "day=6&day=7&time=morning&time=evening&age=5&category=theatre&category=sport&area=lozenets&price=10";

describe("reading filters from an address", () => {
  test("gives every choice", () => {
    expect(parse(EVERYTHING)).toEqual({
      days: [6, 7],
      times: ["morning", "evening"],
      age: 5,
      categories: ["theatre", "sport"],
      area: "lozenets",
      price: "10",
    });
  });

  test.each([
    ["no parameters", ""],
    ["empty values, as a form without scripts sends them", "age=&area=&price=&day="],
    ["parameters of other things", "page=2&from=x&utm_source=chat"],
  ])("gives none for %s", (_what, query) => {
    expect(parse(query)).toEqual(NO_FILTERS);
  });

  test("counts a repeated choice once, in the usual order", () => {
    expect(
      parse("day=7&day=1&day=7&time=evening&time=morning&time=evening"),
    ).toMatchObject({ days: [1, 7], times: ["morning", "evening"] });
  });

  test("takes one age beside an empty one", () => {
    expect(parse("age=&age=0")).toMatchObject({ age: 0 });
  });

  test.each([
    "day=0",
    "day=8",
    "day=06",
    "day=6&day=x",
    "time=night",
    "time=Morning",
    "age=13",
    "age=-1",
    "age=5a",
    "age=05",
    "age=1.5",
    "age=%205",
    "age=5&age=6",
    "age=5&age=5",
    "category=cinema",
    "category=toString",
    "area=center",
    "area=toString",
    "area=%D0%9B%D0%BE%D0%B7%D0%B5%D0%BD%D0%B5%D1%86",
    "area=lozenets&area=mladost",
    "price=0",
    "price=15",
    "price=10&price=20",
  ])("refuses %s", (query) => {
    expect(parse(query)).toBeNull();
  });
});

describe("writing filters into an address", () => {
  test("leaves out what isn't chosen", () => {
    expect(filterQuery(NO_FILTERS)).toBe("");
    expect(filterQuery({ ...NO_FILTERS, age: 0 })).toBe("age=0");
  });

  test("has one fixed order, and reads back the same", () => {
    const mixed = EVERYTHING.split("&").reverse().join("&");

    expect(filterQuery(parse(mixed)!)).toBe(EVERYTHING);
  });
});

describe("shortcuts", () => {
  const ADDRESSES = {
    weekend: "/?day=6&day=7",
    free: "/?price=free",
    morning: "/?time=morning",
  };

  test("each has the address of the same choice in the filters", () => {
    expect(
      Object.fromEntries(
        Object.entries(SHORTCUTS).map(([name, filters]) => [
          name,
          listHref(filters),
        ]),
      ),
    ).toEqual(ADDRESSES);
  });

  test.each([
    ["day=6&day=7", "weekend"],
    ["day=7&age=&day=6", "weekend"],
    ["price=free", "free"],
    ["time=morning", "morning"],
    ["", null],
    ["day=6", null],
    ["day=5&day=6&day=7", null],
    ["day=6&day=7&age=5", null],
    ["day=6&day=7&age=0", null],
    ["price=10", null],
    ["price=free&category=theatre", null],
    ["time=morning&time=evening", null],
    ["time=morning&area=lozenets", null],
    ["time=morning&price=free", null],
  ])("with the filters %j the chosen one is %j", (query, shortcut) => {
    expect(chosenShortcut(parse(query)!)).toBe(shortcut);
  });
});

test("there are 24 different districts, in Bulgarian order", () => {
  const names = Object.values(AREA_NAMES);

  expect(new Set(names).size).toBe(24);
  expect(names).toEqual([...names].sort(new Intl.Collator("bg").compare));
  for (const inAddress of Object.keys(AREA_NAMES)) {
    expect(inAddress).toMatch(/^[a-z]+(-[a-z]+)*$/);
  }
});
