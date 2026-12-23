import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

import { programmeUrl, readProgramme } from "../collector/puppet-theatre";

const DECEMBER = { year: 2026, month: 12 };
const JANUARY = { year: 2027, month: 1 };
const FEBRUARY = { year: 2027, month: 2 };

function savedPage(name: string): string {
  const file = new URL(`sources/puppet-theatre/${name}.html`, import.meta.url);
  return new TextDecoder("windows-1251").decode(readFileSync(file));
}

/** The page with the first `from` changed. Fails if there is none. */
function changed(html: string, from: string, to: string): string {
  expect(html).toContain(from);
  return html.replace(from, () => to);
}

const december = savedPage("programme-2026-12");
const january = savedPage("programme-2027-01");
const february = savedPage("programme-2027-02");

const FIRST_DATE = "10 Януари, неделя, от 11:00 часа";
const FIRST_LINK = 'href="лисичката-и-луната___101"';
const FIRST_MARK = '<span class="recommended-for"> - детска</span>';

describe("a programme page", () => {
  test.each([
    [JANUARY, "https://sofiapuppet.com/programa.php?year=2027&month=01"],
    [DECEMBER, "https://sofiapuppet.com/programa.php?year=2026&month=12"],
  ])("has the address of its month: %o", (month, url) => {
    expect(programmeUrl(month)).toBe(url);
  });

  test("gives the performances in both halls as Bulgarian text", () => {
    const fox = {
      showId: "101",
      title: "Лисичката и луната",
      url: `https://sofiapuppet.com/${encodeURIComponent("лисичката-и-луната")}___101`,
    };
    expect(readProgramme(january, JANUARY).entries).toEqual([
      { ...fox, hall: "gurko", startsAt: "2027-01-10T11:00" },
      {
        showId: "103",
        title: "Голямото пътешествие",
        url: `https://sofiapuppet.com/${encodeURIComponent("голямото-пътешествие")}___103`,
        hall: "gurko",
        startsAt: "2027-01-16T17:00",
      },
      {
        showId: "107",
        title: "Тайната на стария фар",
        url: `https://sofiapuppet.com/${encodeURIComponent("тайната-на-стария-фар")}___107`,
        hall: "gurko",
        startsAt: "2027-01-23T11:00",
      },
      {
        showId: "102",
        title: "ОБЛАЧЕТО БУМ",
        url: `https://sofiapuppet.com/${encodeURIComponent("облачето-бум")}___102`,
        hall: "sakazov",
        // Written as "9:30".
        startsAt: "2027-01-13T09:30",
      },
      { ...fox, hall: "sakazov", startsAt: "2027-01-30T11:00" },
    ]);
  });

  test("can have no performances", () => {
    expect(readProgramme(february, FEBRUARY)).toEqual({
      entries: [],
      skipped: [],
    });
  });

  test("names what it skips: for adults and on other stages", () => {
    const { entries, skipped } = readProgramme(december, DECEMBER);
    expect(skipped).toEqual([
      {
        title: "Нощен влак",
        reason: "for adults",
        startsAt: "2026-12-17T19:00",
      },
      {
        title: "ОБЛАЧЕТО БУМ",
        reason: "on another stage",
        startsAt: "2026-12-16T09:40",
      },
      {
        title: "Песента на щурчето",
        reason: "on another stage",
        startsAt: "2026-12-18T09:30",
      },
    ]);
    // The same show in the theatre's own hall stays.
    expect(
      entries.filter(({ showId }) => showId === "102").map((e) => e.startsAt),
    ).toEqual(["2026-12-13T10:30", "2026-12-13T11:30"]);
    expect(entries).toHaveLength(7);
  });

  test.each([
    [
      "an unknown mark",
      FIRST_MARK,
      '<span class="recommended-for"> - за всички</span>',
      { title: "Лисичката и луната", reason: 'unknown mark "за всички"' },
    ],
    [
      "no mark",
      FIRST_MARK,
      "",
      { title: "Лисичката и луната", reason: "no mark" },
    ],
    [
      "an empty mark",
      FIRST_MARK,
      '<span class="recommended-for"> - </span>',
      { title: "Лисичката и луната", reason: "no mark" },
    ],
    [
      "no title",
      "Лисичката и луната  <span",
      "&nbsp;<span",
      { title: "", reason: "no title, show 101" },
    ],
  ])("skips an entry with %s", (_, from, to, skipped) => {
    const result = readProgramme(changed(january, from, to), JANUARY);
    expect(result.skipped[0]).toEqual({
      ...skipped,
      startsAt: "2027-01-10T11:00",
    });
    expect(result.entries).toHaveLength(4);
  });

  test("reads entities and collapses spaces in a title", () => {
    const html = changed(
      january,
      "Лисичката и луната  <span",
      "&bdquo;Лисичката&ldquo;\n  и&nbsp;&amp; луната <span",
    );
    expect(readProgramme(html, JANUARY).entries[0].title).toBe(
      "„Лисичката“ и & луната",
    );
  });

  test.each([
    ["лисичката-и-луната___101"],
    ["/лисичката-и-луната___101"],
    ["http://sofiapuppet.com/лисичката-и-луната___101"],
    ["https://www.sofiapuppet.com/лисичката-и-луната___101"],
  ])("makes one address of the link %s", (href) => {
    const html = changed(january, FIRST_LINK, `href="${href}"`);
    expect(readProgramme(html, JANUARY).entries[0].url).toBe(
      `https://sofiapuppet.com/${encodeURIComponent("лисичката-и-луната")}___101`,
    );
  });

  test.each([
    ["1 Януари, петък, от 0:00 часа", "2027-01-01T00:00"],
    ["31 Януари, неделя, от 23:59 часа", "2027-01-31T23:59"],
  ])("reads the date %s", (written, startsAt) => {
    const html = changed(january, FIRST_DATE, written);
    expect(readProgramme(html, JANUARY).entries[0].startsAt).toBe(startsAt);
  });
});

describe("a changed programme page is refused", () => {
  test.each([
    [
      "no heading",
      '<h1 class="repertoire-season">Програма Януари 2027</h1>',
      "",
      "programme 2027-01: 0 headings instead of 1",
    ],
    [
      "the heading of another month",
      "Програма Януари 2027</h1>",
      "Програма Февруари 2027</h1>",
      'programme 2027-01: unexpected heading "Програма Февруари 2027"',
    ],
    [
      "the heading of another year",
      "Програма Януари 2027</h1>",
      "Програма Януари 2026</h1>",
      'programme 2027-01: unexpected heading "Програма Януари 2026"',
    ],
    [
      "an unknown hall",
      "Салон “Я. Сакъзов 19”",
      "Салон “Нов 1”",
      'programme 2027-01: unknown hall "Салон “Нов 1”"',
    ],
    [
      "a missing hall",
      '<div class="hall-prog-title">Салон “Я. Сакъзов 19”</div>',
      "",
      'programme 2027-01: no hall "Салон “Я. Сакъзов 19”"',
    ],
    [
      "missing other stages",
      '<div class="hall-prog-title">Представления на други сцени</div>',
      "",
      'programme 2027-01: no hall "Представления на други сцени"',
    ],
    [
      "the same hall twice",
      "Салон “Я. Сакъзов 19”",
      "Салон “Ген. Гурко 14”",
      'programme 2027-01: hall "Салон “Ген. Гурко 14”" is there twice',
    ],
    [
      "a hall without its list",
      '<div class="play-prog-list">',
      '<div class="new-list">',
      'programme 2027-01, Салон “Ген. Гурко 14”: 0 lists instead of 1',
    ],
    [
      "something unknown in a list",
      '<div class="play-prog-item">',
      '<div class="new-item">',
      "programme 2027-01, Салон “Ген. Гурко 14”: not an entry in the list: " +
        '"10 Януари, неделя, от 11:00 часа Лисичката и луната - детска"',
    ],
    [
      "bare text in a list",
      '<div class="play-prog-list">',
      '<div class="play-prog-list">Очаквайте',
      "programme 2027-01, Салон “Ген. Гурко 14”: not an entry in the list: " +
        '"Очаквайте"',
    ],
    [
      "an entry outside the lists",
      '<div class="halls-separator"></div>',
      '<div class="play-prog-item"></div>',
      "programme 2027-01: 1 entries outside the halls",
    ],
  ])("%s", (_, from, to, message) => {
    expect(() => readProgramme(changed(january, from, to), JANUARY)).toThrow(
      new Error(message),
    );
  });

  test.each([
    ["Очаквайте скоро"],
    ["10 Януари, от 11:00 часа"],
    ["10 Януари, неделя, от 11:00 часа ОТМЕНЕНО"],
    ["10 Февруари, сряда, от 11:00 часа"],
    ["0 Януари, неделя, от 11:00 часа"],
    ["32 Януари, понеделник, от 11:00 часа"],
    ["10 Януари, неделя, от 24:00 часа"],
    ["10 Януари, неделя, от 11:60 часа"],
    // 10 January 2027 is a Sunday.
    ["10 Януари, събота, от 11:00 часа"],
  ])("the date %s", (written) => {
    const html = changed(january, FIRST_DATE, written);
    expect(() => readProgramme(html, JANUARY)).toThrow(
      new Error(
        `programme 2027-01, Салон “Ген. Гурко 14”: unexpected date "${written}"`,
      ),
    );
  });

  test.each([
    [""],
    ["лисичката-и-луната"],
    ["лисичката-и-луната___"],
    ["лисичката-и-луната___101?p=1"],
    ["лисичката-и-луната___101#top"],
    ["https://example.com/лисичката___101"],
    ["//example.com/лисичката___101"],
    ["https://sofiapuppet.com.example.com/лисичката___101"],
    ["https://tickets.sofiapuppet.com/лисичката___101"],
    ["javascript:___101"],
    ["https://:___101"],
  ])("the link %j", (href) => {
    const html = changed(january, FIRST_LINK, `href="${href}"`);
    expect(() => readProgramme(html, JANUARY)).toThrow(
      new Error(
        `programme 2027-01, Салон “Ген. Гурко 14”, 2027-01-10T11:00: unexpected link "${href}"`,
      ),
    );
  });

  test("something new in an entry, such as a notice that it is cancelled", () => {
    const html = changed(january, FIRST_DATE, `${FIRST_DATE}</div>\n<div>Отменено`);
    expect(() => readProgramme(html, JANUARY)).toThrow(
      new Error(
        "programme 2027-01, Салон “Ген. Гурко 14”: an entry isn't a date and a link: " +
          '"10 Януари, неделя, от 11:00 часа Отменено Лисичката и луната - детска"',
      ),
    );
  });

  test.each([
    ["for adults", january, JANUARY, "21 Януари, четвъртък"],
    ["on other stages", december, DECEMBER, "16 Декември, сряда"],
  ])("also in entries %s", (_, html, month, date) => {
    const wrongDay = changed(html, date, date.replace(/, .*/, ", неделя"));
    expect(() => readProgramme(wrongDay, month)).toThrow("unexpected date");
  });

  test("with a message that fits in one log line", () => {
    const html = changed(january, FIRST_DATE, "Очаквайте\n".repeat(500));
    let message = "";
    try {
      readProgramme(html, JANUARY);
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain("unexpected date");
    expect(message).not.toContain("\n");
    expect(message.length).toBeLessThan(250);
  });
});
