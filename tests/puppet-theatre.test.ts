import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

import {
  type ProgrammeEntry,
  programmeUrl,
  readProgramme,
  readShow,
  type Show,
  toEvents,
} from "../collector/puppet-theatre";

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

const fox = savedPage("show-101-with-age");
const cloud = savedPage("show-102-age-without-plus");
const journey = savedPage("show-103-family");
const cricket = savedPage("show-104-credits-in-text");
const lighthouse = savedPage("show-107-too-old");

const FOX_BADGE = '<div class="recommended-age">4+</div>';
const JOURNEY_TEXT =
  "Цялото семейство се качва на един балон и открива, че най-хубавото пътешествие е заедно.";

/** What the site would show for a text, given as HTML. */
function descriptionOf(html: string): string | null {
  return readShow(changed(journey, JOURNEY_TEXT, html)).description;
}

describe("a show's page", () => {
  test("gives the title, the youngest age and only the text about the story", () => {
    expect(readShow(fox)).toEqual({
      title: "Лисичката и луната",
      ageMin: 4,
      description:
        "Една любопитна лисичка тръгва да търси луната...\n" +
        "\"Лисичката и луната\" е история за смелостта и за приятелите, които срещаме по пътя.\n" +
        "Представление за деца над 4 години",
    });
  });

  test("can have an age without a plus, and a title in capitals", () => {
    expect(readShow(cloud)).toEqual({
      title: "ОБЛАЧЕТО БУМ",
      ageMin: 3,
      description:
        "“Облачето Бум” е спектакъл за едно облаче, което се страхува от собствения си гръм.",
    });
  });

  test("for a family can have no age", () => {
    expect(readShow(journey)).toEqual({
      title: "Голямото пътешествие",
      ageMin: null,
      description: JOURNEY_TEXT,
    });
  });

  test("can be for the youngest", () => {
    const html = changed(fox, FOX_BADGE, FOX_BADGE.replace("4+", "0"));
    expect(readShow(html).ageMin).toBe(0);
  });

  test.each([["4-8"], ["над 4"], ["4 месеца"], ["400"], [""]])(
    "keeps the age badge %j as unreadable, not as a missing one",
    (badge) => {
      const html = changed(fox, FOX_BADGE, FOX_BADGE.replace("4+", badge));
      expect(readShow(html)).toMatchObject({
        ageMin: null,
        unreadableAge: badge,
      });
    },
  );

  test.each([
    ["no title", '<h1 class="play-title-detail">', "<h1>", "0 titles instead of 1"],
    ["an empty title", "Лисичката и луната </h1>", "&nbsp;</h1>", "the title is empty"],
  ])("with %s is refused", (_, from, to, message) => {
    expect(() => readShow(changed(fox, from, to))).toThrow(
      new Error(`show page: ${message}`),
    );
  });
});

describe("a show's description", () => {
  test("keeps lines, without formatting, empty lines and repeated spaces", () => {
    const html =
      "<p>Първи&nbsp; <b>ред</b>\n със &laquo;знак&raquo;</p><p> </p><br><br>" +
      "<ul><li>второ</li><li>трето</li></ul>край<style>p { color: red }</style>";
    expect(descriptionOf(html)).toBe(
      "Първи ред със «знак»\nвторо\nтрето\nкрай",
    );
  });

  test.each([[""], ["&nbsp;<br /> "]])("is missing when it is %j", (html) => {
    expect(descriptionOf(html)).toBeNull();
  });

  test("is missing when the page has no such block", () => {
    const html = changed(journey, 'class="play-subject"', 'class="other"');
    expect(readShow(html).description).toBeNull();
  });

  test("is missing when it is longer than 1,500 characters", () => {
    expect(descriptionOf("а".repeat(1500))).toHaveLength(1500);
    expect(descriptionOf("а".repeat(1501))).toBeNull();
  });

  test("is missing when the text lists the people behind the show", () => {
    expect(readShow(cricket).description).toBeNull();
  });

  test.each([
    ["Режисьор Измислено Име"],
    ["РЕЖИСУРА ИЗМИСЛЕНО ИМЕ"],
    ["режисьорка Измислено Име"],
    ["Сценография Измислено Име"],
    ["Сценограф Измислено Име"],
    ["Драматизация Измислено Име"],
    ["Адаптация Измислено Име"],
    ["Костюми Измислено Име"],
    ["Кукли Измислено Име"],
    ["Музика Измислено Име"],
    ["Музикално оформление Измислено Име"],
    ["Композитор Измислено Име"],
    ["Либрето Измислено Име"],
    ["Превод Измислено Име"],
    ["Преводач Измислено Име"],
    ["Хореография Измислено Име"],
    ["Хореограф Измислено Име"],
    ["Художник Измислено Име"],
    ["Художничка Измислено Име"],
    ["Художествено осветление Измислено Име"],
    ["Диригент Измислено Име"],
    ["Фотограф Измислено Име"],
    ["Участват Измислено Име"],
    ["Участва Измислено Име"],
    ["С участието на Измислено Име"],
    ["В ролите Измислено Име"],
    ["Изпълняват Измислено Име"],
    ["Изпълнители Измислено Име"],
    ["Автор Измислено Име"],
    ["Сценарий Измислено Име"],
    ["Постановка Измислено Име"],
    ["Актьори Измислено Име"],
    ["Играят Измислено Име"],
    ["• Режисьор Измислено Име"],
    ["<strong>Режисьор</strong> Измислено Име"],
    ["<table><tr><td>Режисьор</td><td>Измислено Име</td></tr></table>"],
  ])("is missing when a line starts with a credit: %s", (credit) => {
    expect(descriptionOf(`Една история.<br />${credit}`)).toBeNull();
  });

  test.each([
    ["режисьор: Измислено Име"],
    ["Режисьор : Измислено Име"],
    ["<b>режисьор</b>: Измислено Име"],
    ["музика - Измислено Име"],
    ["музика – Измислено Име"],
    ["музика — Измислено Име"],
    ["сценография и костюми: Измислено Име"],
    ["художник-постановчик Измислено Име"],
    ["музика<br />- Измислено Име"],
  ])("is missing when a credit follows other text: %s", (credit) => {
    expect(descriptionOf(`Една история, ${credit}`)).toBeNull();
  });

  test.each([
    ["В представлението участват Име Първо, Име Второ и Име Трето."],
    ["Ролите изпълняват Име Първо и Име Второ"],
    ["Спектакълът е с участието на Име Първо и Име Второ"],
    [
      "Приказка за лисица. Режисьор Име Първо, сценография Име Второ, музика Име Трето",
    ],
    ["Текст и режисура Име Първо"],
    ["Декор и костюми Име Първо"],
    ["Текст: Име Първо<br>Декор: Име Второ"],
    ["Историята е добра. Режисьор на спектакъла: Име Първо"],
    ["Асистент-режисьор Име"],
    ["Художествен ръководител: Име"],
    // One for each word that is enough anywhere in the text.
    ["История, сценография Име Първо"],
    ["История, хореография Име Първо"],
    ["История, композитор Име Първо"],
    ["История, драматизация Име Първо"],
    ["История, в ролите Име Първо"],
    ["История с участието<br>на Име Първо"],
    // One for each word that counts only as a credit.
    ["Текст Име Първо"],
    ["Асистент Име Първо"],
    ["Сценична версия Име Първо"],
    ["Мултимедия Име Първо"],
    ["Песни Име Първо"],
    ["Музикален съпровод Име Първо"],
  ])("is missing when it names people: %s", (html) => {
    expect(descriptionOf(html)).toBeNull();
  });

  test.each([
    ["no text", "&nbsp;"],
    ["too long", "а".repeat(1501)],
    ["credits", "Режисьор: Измислено Име"],
  ])("says why it is missing: %s", (reason, html) => {
    const show = readShow(changed(journey, JOURNEY_TEXT, html));
    expect(show.whyNoDescription).toBe(reason);
  });

  test("gives no reason when it is there", () => {
    expect(readShow(journey)).not.toHaveProperty("whyNoDescription");
  });

  test("stays when a story has a text, songs and an assistant", () => {
    const text = "Щурчето и неговият асистент пишат текст за нови песни.";
    expect(descriptionOf(text)).toBe(text);
  });

  test.each([
    ["Куклен спектакъл за смела лисичка."],
    ["Музикална приказка с много песни."],
    ["Весела история с кукли и музика за най-малките."],
    ["Децата помагат на художника да намери боите си."],
    ["Прекуклила се гъсеница: история за промяната."],
  ])("stays when it only talks about the story: %s", (text) => {
    expect(descriptionOf(text)).toBe(text);
  });
});

describe("events", () => {
  const entry: ProgrammeEntry = {
    showId: "101",
    title: "В програмата",
    url: "https://sofiapuppet.com/x___101",
    hall: "gurko",
    startsAt: "2027-01-10T11:00",
  };
  const show: Show = {
    title: "Лисичката и луната",
    ageMin: 4,
    description: "История.",
  };

  test("hold what the theatre states and nothing else", () => {
    expect(toEvents([entry], new Map([["101", show]]))).toEqual({
      events: [
        {
          key: "101/gurko",
          title: "Лисичката и луната",
          category: "theatre",
          area: null,
          age_min: 4,
          description: "История.",
          venue: "Салон „Ген. Гурко“",
          address: "ул. „Ген. Гурко“ 14",
          organiser: "Столичен куклен театър",
          organiser_url: "https://sofiapuppet.com/x___101",
          performances: ["2027-01-10T11:00"],
        },
      ],
      skipped: [],
    });
  });

  test("are one for each hall, with sorted performances without repeats", () => {
    const { events } = toEvents(
      [
        { ...entry, startsAt: "2027-01-30T11:00" },
        { ...entry, hall: "sakazov" },
        entry,
        { ...entry, startsAt: "2027-01-30T11:00" },
      ],
      new Map([["101", show]]),
    );
    expect(events).toMatchObject([
      {
        key: "101/gurko",
        performances: ["2027-01-10T11:00", "2027-01-30T11:00"],
      },
      {
        key: "101/sakazov",
        venue: "Салон „Янко Сакъзов“",
        address: "бул. „Янко Сакъзов“ 19",
        performances: ["2027-01-10T11:00"],
      },
    ]);
  });

  test("include a family show whose age isn't stated", () => {
    const { events } = toEvents([entry], new Map([["101", readShow(journey)]]));
    expect(events).toMatchObject([{ age_min: null }]);
  });

  test("are workshops when the title says so", () => {
    const titles = ["Зимна творческа работилница", "РАБОТИЛНИЦА за кукли"];
    for (const title of titles) {
      const { events } = toEvents([entry], new Map([["101", { ...show, title }]]));
      expect(events).toMatchObject([{ title, category: "workshop" }]);
    }
  });

  test("leave out shows for older children, named once", () => {
    const shows = new Map([["101", readShow(lighthouse)]]);
    expect(toEvents([entry, { ...entry, hall: "sakazov" }], shows)).toEqual({
      events: [],
      skipped: [{ title: "Тайната на стария фар", reason: "from age 13" }],
    });
  });

  test("include shows from age 12", () => {
    const { events } = toEvents([entry], new Map([["101", { ...show, ageMin: 12 }]]));
    expect(events).toMatchObject([{ age_min: 12 }]);
  });

  test("leave out a show whose age badge can't be read", () => {
    const unclear = { ...show, ageMin: null, unreadableAge: "4-8" };
    expect(toEvents([entry], new Map([["101", unclear]]))).toEqual({
      events: [],
      skipped: [
        { title: "Лисичката и луната", reason: 'unreadable age "4-8"' },
      ],
    });
  });

  test("need the page of every show", () => {
    expect(() => toEvents([entry], new Map())).toThrow(
      new Error("show 101: its page wasn't read"),
    );
  });
});
