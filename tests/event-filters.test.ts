import { describe, expect, test } from "vitest";

import {
  filterQuery,
  listHref,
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
});
