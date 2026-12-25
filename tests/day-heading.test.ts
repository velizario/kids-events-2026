import { afterAll, describe, expect, test, vi } from "vitest";

import { dayParts, formatDay, formatLastCheck } from "../app/texts/bg";

// As in event-card.test.ts: on a machine in Sofia a missing time zone wouldn't
// show, and a date formatter keeps the zone it was built in on import.
const machineZone = vi.hoisted(() => {
  const zone = process.env.TZ;
  process.env.TZ = "America/New_York";
  return zone;
});

afterAll(() => {
  if (machineZone === undefined) delete process.env.TZ;
  else process.env.TZ = machineZone;
});

const inDecember = "2026-12-24T10:00:00.000Z";

describe("last check", () => {
  test("has the date without a weekday", () => {
    expect(formatLastCheck("2026-12-23", inDecember)).toBe(
      "Последна проверка: 23 декември",
    );
  });
});

describe("parts of a calendar page", () => {
  test("Day this year: the weekday, the day and the month", () => {
    expect(dayParts("2026-12-25", inDecember)).toEqual({
      weekday: "Петък",
      date: "25",
      month: "декември",
      year: null,
    });
  });
});

describe("day heading", () => {
  test("has the weekday and the date", () => {
    expect(formatDay("2026-12-25", inDecember)).toBe("Петък, 25 декември");
  });

  test("has the year when it isn't the current one", () => {
    expect(formatDay("2027-01-06", inDecember)).toBe("Сряда, 6 януари 2027 г.");
    expect(formatDay("2026-12-31", "2027-01-01T10:00:00.000Z")).toBe(
      "Четвъртък, 31 декември 2026 г.",
    );
  });

  test("takes the current year from Sofia", () => {
    // Half past midnight on 1 January in Sofia.
    const newYear = "2026-12-31T22:30:00.000Z";

    expect(formatDay("2027-01-01", newYear)).toBe("Петък, 1 януари");
  });
});
