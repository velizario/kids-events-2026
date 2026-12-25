import { expect, test } from "vitest";

import { cardColour, dayColour, eventColour } from "../app/domain/list-colours";

const places = Array.from({ length: 60 }, (_, place) => place);

test("days take turns: sky, cream, pink and again", () => {
  expect([0, 1, 2, 3, 4].map(dayColour)).toEqual([
    "sky",
    "cream",
    "pink",
    "sky",
    "cream",
  ]);
});

test.each([
  ["sky", 0],
  ["cream", 1],
  ["pink", 2],
])(
  "Day full of theatre: on %s no card has the colour of the one before it",
  (background, day) => {
    expect(dayColour(day)).toBe(background);
    const colours = places.map((place) => cardColour(day, place));

    // Long enough for the order to start again many times.
    for (const place of places.slice(1)) {
      expect(colours[place], `card ${place}`).not.toBe(colours[place - 1]);
    }
    expect(new Set(colours).size).toBeGreaterThanOrEqual(4);
  },
);

test.each([
  ["cream", 1, ["peach", "yellow"]],
  ["pink", 2, ["peach", "rose"]],
])("on %s no card fades into its day", (background, day, tooClose) => {
  expect(dayColour(day)).toBe(background);
  const colours = places.map((place) => cardColour(day, place));

  for (const colour of tooClose) expect(colours).not.toContain(colour);
});

const ids = Array.from(
  { length: 60 },
  (_, number) => `5eed0000-0000-4000-8000-${String(number).padStart(12, "0")}`,
);

test("an event's page always has the same colour", () => {
  // Written out, so that a new rule can't change every page unseen.
  expect(eventColour("3f2a9c4e-7b1d-4e8a-9c55-0d6be1f7a213")).toBe("rose");
  expect(ids.map(eventColour)).toEqual(ids.map(eventColour));
});

test("the pages of events use all four colours that go on cream", () => {
  expect(new Set(ids.map(eventColour))).toEqual(
    new Set(["blue", "rose", "green", "lilac"]),
  );
});

test("without an ID an event has the first colour", () => {
  expect(eventColour(undefined)).toBe("blue");
});
