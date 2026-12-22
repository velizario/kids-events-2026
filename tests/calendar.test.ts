import { describe, expect, test } from "vitest";

import { calendarFile } from "../app/domain/calendar";

const event = {
  eventId: "5eed0000-0000-4000-8000-000000000001",
  title: "Снежно мече",
  venue: "Куклен театър",
  address: "ул. „Примерна“ 1",
};
// 10:30 to 11:15 in Sofia.
const performance = {
  startsAt: "2026-12-26T08:30:00Z",
  endsAt: "2026-12-26T09:15:00Z",
};
const context = {
  city: "София",
  pageUrl: "https://kids.example/events/5eed0000-0000-4000-8000-000000000001",
  madeAt: new Date("2026-12-22T12:00:00.123Z"),
};

const make = (changes: Partial<typeof event> | object = {}) =>
  calendarFile({ ...event, ...changes }, performance, context);

/** The content lines, with folded ones joined again. */
const linesOf = (file: string) =>
  file.replaceAll("\r\n ", "").split("\r\n").slice(0, -1);

const valueOf = (file: string, name: string) =>
  linesOf(file)
    .find((line) => line.startsWith(`${name}:`))
    ?.slice(name.length + 1);

/** What a calendar shows for a TEXT value. */
const read = (value: string) =>
  value.replace(/\\(.)/g, (_, c: string) => (c === "n" ? "\n" : c));

test("a performance with a known end is one entry with both times in UTC", () => {
  const file = make();

  expect(linesOf(file)).toEqual([
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//kids-events//BG",
    "BEGIN:VEVENT",
    "UID:5eed0000-0000-4000-8000-000000000001-20261226T083000Z",
    "DTSTAMP:20261222T120000Z",
    "DTSTART:20261226T083000Z",
    "DTEND:20261226T091500Z",
    "SUMMARY:Снежно мече",
    "LOCATION:Куклен театър\\, ул. „Примерна“ 1\\, София",
    "URL:https://kids.example/events/5eed0000-0000-4000-8000-000000000001",
    "END:VEVENT",
    "END:VCALENDAR",
  ]);
  expect(file.endsWith("END:VCALENDAR\r\n")).toBe(true);
  expect(file.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
});

test("a performance with an unknown end has no end and no duration", () => {
  const file = calendarFile(
    event,
    { ...performance, endsAt: null },
    context,
  );

  expect(valueOf(file, "DTSTART")).toBe("20261226T083000Z");
  expect(file).not.toMatch(/DTEND|DURATION/);
});

test("special characters are escaped and read as on the page", () => {
  const title = `Мече; сняг, \\ още\nвтора част\r\nтрета ${"и още ".repeat(20)}`;

  const file = make({ title });

  expect(valueOf(file, "SUMMARY")).toMatch(
    /^Мече\\; сняг\\, \\\\ още\\nвтора част\\nтрета /,
  );
  expect(read(valueOf(file, "SUMMARY")!)).toBe(title.replace("\r\n", "\n"));
});

describe("long lines", () => {
  const bytes = (line: string) => Buffer.byteLength(line, "utf8");

  test("are folded at 75 bytes without splitting a letter", () => {
    const title = "ж".repeat(100);

    const lines = make({ title }).split("\r\n");

    const first = lines.findIndex((line) => line.startsWith("SUMMARY:"));
    // "SUMMARY:" is 8 bytes and each letter 2: the 34th would end at byte 76.
    expect(lines.slice(first, first + 3)).toEqual([
      `SUMMARY:${"ж".repeat(33)}`,
      ` ${"ж".repeat(37)}`,
      ` ${"ж".repeat(30)}`,
    ]);
    expect(Math.max(...lines.map(bytes))).toBe(75);
  });

  test("keep characters outside the basic plane whole", () => {
    const title = "🎭".repeat(60);

    const file = make({ title });

    for (const line of file.split("\r\n")) {
      expect(bytes(line)).toBeLessThanOrEqual(75);
      // Half of a pair doesn't survive the round trip.
      expect(Buffer.from(line).toString()).toBe(line);
    }
    expect(valueOf(file, "SUMMARY")).toBe(title);
  });
});

test("the same performance has the same identity each time", () => {
  const later = { ...context, madeAt: new Date("2026-12-23T00:00:00Z") };
  const uid = valueOf(make(), "UID");

  expect(valueOf(calendarFile(event, performance, later), "UID")).toBe(uid);
  const other = { ...performance, startsAt: "2026-12-27T08:30:00Z" };
  expect(valueOf(calendarFile(event, other, context), "UID")).not.toBe(uid);
});

test.each([
  [{ venue: null }, "ул. „Примерна“ 1\\, София"],
  // Without an address the city isn't added.
  [{ address: null }, "Куклен театър"],
  [{ venue: null, address: null }, undefined],
])("the location of %j holds only what is known", (changes, location) => {
  expect(valueOf(make(changes), "LOCATION")).toBe(location);
});
