import { expect, test } from "vitest";

import { cardColour, dayColour } from "../app/domain/list-colours";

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
