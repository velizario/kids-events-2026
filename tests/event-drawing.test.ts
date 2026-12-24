import { expect, test } from "vitest";

import { drawingNumber } from "../app/domain/event-drawing";

const uuid = (start: string, number: number) =>
  `${start}-0000-4000-8000-${number.toString(16).padStart(12, "0")}`;

/** How many of the IDs get each drawing. */
function spread(ids: string[]): number[] {
  const counts = [0, 0, 0];
  for (const id of ids) counts[drawingNumber(id, 3)]++;
  return counts;
}

test("an event always gets the same drawing", () => {
  const id = "3f2a9c4e-7b1d-4e8a-9c55-0d6be1f7a213";

  // A written-out number, so that a new rule can't change every picture unseen.
  expect(drawingNumber(id, 3)).toBe(1);
});

test.each([
  [
    "random IDs",
    Array.from({ length: 900 }, (_, i) =>
      uuid(((i * 2_654_435_761) % 2 ** 32).toString(16).padStart(8, "0"), i),
    ),
  ],
  [
    "IDs that differ only at the end",
    Array.from({ length: 900 }, (_, i) => uuid("5eed0000", i)),
  ],
])("all drawings are used about as often for %s", (_, ids) => {
  for (const count of spread(ids)) expect(count).toBeGreaterThan(250);
});

test("a few events in a row already have all three drawings", () => {
  for (const first of [1, 10, 100]) {
    const ids = Array.from({ length: 6 }, (_, i) => uuid("5eed0000", first + i));
    expect(spread(ids)).not.toContain(0);
  }
});

test("without an ID it is the first drawing", () => {
  expect(drawingNumber(undefined, 3)).toBe(0);
});
