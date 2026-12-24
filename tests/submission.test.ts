import { describe, expect, test } from "vitest";

import { sofiaMoment } from "../app/domain/moment";
import { parseSubmission, type SubmissionForm } from "../app/domain/submission";
import { dateMistakes, fieldMistakes } from "../app/texts/bg";

/** 20:00 in Sofia. */
const NOW = new Date("2026-12-24T18:00:00.000Z");

const ONLY_REQUIRED: SubmissionForm = {
  title: "Ателие за маски",
  category: "workshop",
  description: "Децата правят маски от хартия.",
  venue: "Работилница Пример",
  address: "ул. Примерна 1",
  area: "",
  ageMin: "4",
  ageMax: "",
  free: false,
  priceMin: "",
  priceMax: "",
  organiser: "Клуб Пример",
  organiserUrl: "",
  contactEmail: "sender@example.test",
  dates: [{ day: "2027-01-10", start: "11:00", end: "" }],
};

const parse = (changes: Partial<SubmissionForm> = {}, now = NOW) =>
  parseSubmission({ ...ONLY_REQUIRED, ...changes }, now);

/** What is sent to the database; fails if something is refused. */
function accepted(changes: Partial<SubmissionForm> = {}, now = NOW) {
  const { submission, mistakes } = parse(changes, now);
  expect(mistakes).toBeNull();
  return submission!;
}

/** The mistakes of fields, when no row of dates has one. */
function refused(changes: Partial<SubmissionForm>) {
  const { submission, mistakes } = parse(changes);
  expect(submission).toBeNull();
  expect(mistakes!.dateRows.filter(Boolean)).toEqual([]);
  return mistakes!.fields;
}

/** A row written as "2027-01-10 11:00 12:30"; "-" leaves a part empty. */
function row(text: string) {
  const [day = "", start = "", end = ""] = text
    .split(" ")
    .map((part) => (part === "-" ? "" : part));
  return { day, start, end };
}

/** The mistake of each row, when no field has one. */
function refusedRows(rows: string[], now = NOW) {
  const { submission, mistakes } = parse({ dates: rows.map(row) }, now);
  expect(submission).toBeNull();
  expect(mistakes!.fields).toEqual({});
  return mistakes!.dateRows;
}

const performances = (rows: string[], now = NOW) =>
  accepted({ dates: rows.map(row) }, now).performances;

describe("details", () => {
  test("only what is required: the others are not known", () => {
    expect(accepted()).toEqual({
      title: "Ателие за маски",
      category: "workshop",
      description: "Децата правят маски от хартия.",
      venue: "Работилница Пример",
      address: "ул. Примерна 1",
      area: null,
      age_min: 4,
      age_max: null,
      price_min: null,
      price_max: null,
      organiser: "Клуб Пример",
      organiser_url: null,
      contact_email: "sender@example.test",
      performances: [{ starts_at: "2027-01-10T09:00:00.000Z", ends_at: null }],
    });
  });

  test("everything: the district is sent by its name", () => {
    expect(
      accepted({
        area: "krasna-polyana",
        ageMin: "0",
        ageMax: "12",
        priceMin: "8",
        priceMax: "12",
        organiserUrl: "https://example.test/маски?a=1",
        dates: [row("2027-01-10 11:00 12:30")],
      }),
    ).toMatchObject({
      area: "Красна поляна",
      age_min: 0,
      age_max: 12,
      price_min: 8,
      price_max: 12,
      organiser_url: "https://example.test/маски?a=1",
      performances: [
        {
          starts_at: "2027-01-10T09:00:00.000Z",
          ends_at: "2027-01-10T10:30:00.000Z",
        },
      ],
    });
  });

  test.each([
    "title",
    "category",
    "description",
    "venue",
    "address",
    "ageMin",
    "organiser",
    "contactEmail",
  ] as const)("without %s it is refused", (field) => {
    expect(refused({ [field]: "" })).toEqual({ [field]: "missing" });
  });

  test("all mistakes are found at once", () => {
    const { mistakes } = parse({
      title: "",
      contactEmail: "sender",
      dates: [row("2027-01-10 -")],
    });

    expect(mistakes).toEqual({
      fields: { title: "missing", contactEmail: "invalid" },
      dateRows: ["missingStart"],
    });
  });

  test.each([
    ["category", "cinema"],
    ["category", "toString"],
    ["category", "theatre "],
    ["category", "\0"],
    ["area", "center"],
    ["area", "toString"],
    ["area", "Лозенец"],
    ["area", "\0"],
    ["ageMin", "13"],
    ["ageMin", "-1"],
    ["ageMin", "1.5"],
    ["ageMin", "05"],
    ["ageMin", "\0"],
    ["ageMax", "13"],
    ["ageMax", " "],
    ["ageMax", "\0"],
  ] as const)("%s %j isn't offered, so it is refused", (field, value) => {
    expect(refused({ [field]: value })).toEqual({ [field]: "unknown" });
  });

  test("the oldest age can be the youngest, but not below it", () => {
    expect(accepted({ ageMin: "10", ageMax: "10" }).age_max).toBe(10);
    expect(refused({ ageMin: "10", ageMax: "9" })).toEqual({
      ageMax: "belowYoungest",
    });
  });
});

const REQUIRED_TEXTS = [
  "title",
  "description",
  "venue",
  "address",
  "organiser",
  "contactEmail",
] as const;
const TEXTS = [...REQUIRED_TEXTS, "organiserUrl"] as const;

/** A valid value of so many characters. */
const ofLength = {
  title: (length: number) => "ж".repeat(length),
  description: (length: number) => "ж".repeat(length),
  venue: (length: number) => "ж".repeat(length),
  address: (length: number) => "ж".repeat(length),
  organiser: (length: number) => "ж".repeat(length),
  organiserUrl: (length: number) => "https://a.test/".padEnd(length, "x"),
  // Long after the @: before it, an address has at most 64 characters.
  contactEmail: (length: number) =>
    `sender@${"x".repeat(length - "sender@.example.test".length)}.example.test`,
};

describe("texts", () => {
  test.each([
    ["title", "title", 120],
    ["description", "description", 2000],
    ["venue", "venue", 120],
    ["address", "address", 200],
    ["organiser", "organiser", 120],
    ["organiserUrl", "organiser_url", 500],
    ["contactEmail", "contact_email", 254],
  ] as const)("%s has at most its limit", (field, key, limit) => {
    const longest = ofLength[field](limit);

    expect(accepted({ [field]: longest })[key]).toBe(longest);
    expect(refused({ [field]: ofLength[field](limit + 1) })).toEqual({
      [field]: "tooLong",
    });
    expect(fieldMistakes[field].tooLong).toContain(String(limit));
  });

  test("characters are counted as the database counts them", () => {
    // Two UTF-16 units each.
    expect(accepted({ title: "🎭".repeat(120) }).title).toHaveLength(240);
    expect(refused({ title: "🎭".repeat(121) })).toEqual({ title: "tooLong" });
    // Space around the text doesn't count, and a line break is one character.
    expect(accepted({ title: ` ${"ж".repeat(120)}\t` }).title).toBe(
      "ж".repeat(120),
    );
    expect(
      accepted({ description: `\r\n${"ж\r\n".repeat(999)}жж` }).description,
    ).toBe(`${"ж\n".repeat(999)}жж`);
    expect(refused({ description: `${"ж\r\n".repeat(999)}жжж` })).toEqual({
      description: "tooLong",
    });
  });

  test("line breaks end up in a form that the database doesn't change", () => {
    for (const [typed, stored] of [
      ["a\r\r\nb", "a\nb"],
      ["a\r\r\r\n\r\nb", "a\n\nb"],
    ]) {
      expect(accepted({ description: typed }).description).toBe(stored);
    }
  });

  test.each(TEXTS)("space around %s is removed", (field) => {
    const value = ofLength[field](30);

    expect(
      Object.values(accepted({ [field]: `\u00A0\n${value} \uFEFF` })),
    ).toContain(value);
  });

  // The database sees some of these as space, although trim() leaves them.
  test.each([
    " ",
    "\r\n\t",
    "\u00A0\u3000",
    "\u0085",
    "\u001C",
    "\u180E",
    "\u200B",
  ])("a text of only %j is missing", (blank) => {
    for (const field of REQUIRED_TEXTS) {
      expect(refused({ [field]: blank })).toEqual({ [field]: "missing" });
    }
  });

  test.each(["\0", "\uD83C", "\uDFAD"])(
    "%j can't be stored, so no text may have it",
    (character) => {
      for (const field of TEXTS) {
        const value = ofLength[field](30);
        for (const text of [value + character, character + value, character]) {
          expect(refused({ [field]: text })).toEqual({ [field]: "unreadable" });
        }
      }
    },
  );

  test("page code stays as it was typed", () => {
    const description = "<script>alert(1)</script> & 'още'";

    expect(accepted({ description }).description).toBe(description);
  });

  test.each([
    "a@b.c",
    "first.last+events@mail.example.test",
  ])("the email %s is accepted", (contactEmail) => {
    expect(accepted({ contactEmail }).contact_email).toBe(contactEmail);
  });

  test.each([
    "sender",
    "sender@example",
    "@example.test",
    "sender@.",
    "sender@example.",
    "sender@@example.test",
    "sen der@example.test",
    "sender@example.test, other@example.test",
    "sender\u0085@example.test",
    "sender@exam\u200Bple.test",
    "sender@example.test\u001C",
    "a,b@example.test",
    "sender@example..test",
  ])("the email %j is refused", (contactEmail) => {
    expect(refused({ contactEmail })).toEqual({ contactEmail: "invalid" });
  });

  test.each([
    // The first letter is Cyrillic and looks the same.
    "\u0430nna@example.test",
    "sender@ex\u0430mple.test",
    "иван@пример.тест",
    "иван",
    "josé@example.test",
  ])("the email %s has to be in Latin letters", (contactEmail) => {
    expect(refused({ contactEmail })).toEqual({ contactEmail: "notLatin" });
  });

  test("the organiser's link can be http, or only space", () => {
    expect(accepted({ organiserUrl: "http://example.test" })).toMatchObject({
      organiser_url: "http://example.test",
    });
    expect(accepted({ organiserUrl: " \n" }).organiser_url).toBeNull();
  });

  test.each([
    "javascript:alert(1)",
    "www.example.org",
    "//example.test",
    "ftp://example.test",
    "HTTPS://example.test",
    "https://",
    "https:// example.test",
    "https://example.test/a b",
    "https://example.test/\u0085",
    "javascript:alert(1)\nhttps://example.test",
    "\u0085",
  ])("the link %j is refused", (organiserUrl) => {
    expect(refused({ organiserUrl })).toEqual({ organiserUrl: "invalid" });
  });
});

describe("price", () => {
  const price = (changes: Partial<SubmissionForm>) => {
    const { price_min, price_max } = accepted(changes);
    return [price_min, price_max];
  };

  test.each([
    ["7,50", 7.5],
    ["7.50", 7.5],
    ["7,5", 7.5],
    [" 8 ", 8],
    ["0", 0],
    ["0,01", 0.01],
    ["999999,99", 999999.99],
  ])("one price %j is the lowest and the highest", (priceMin, amount) => {
    expect(price({ priceMin })).toEqual([amount, amount]);
  });

  test("a range has both", () => {
    expect(price({ priceMin: "8", priceMax: "12,5" })).toEqual([8, 12.5]);
    expect(price({ priceMin: "8", priceMax: "8.00" })).toEqual([8, 8]);
  });

  test("free is zero, and nothing said is not known", () => {
    expect(price({ free: true })).toEqual([0, 0]);
    expect(price({ priceMin: " ", priceMax: "" })).toEqual([null, null]);
  });

  test.each([
    { priceMin: "8" },
    { priceMax: "8" },
    { priceMin: "8", priceMax: "12" },
    { priceMin: "0" },
    { priceMin: "abc" },
  ])("free together with %j is refused", (prices) => {
    expect(refused({ free: true, ...prices })).toEqual({ free: "withPrice" });
  });

  test("a highest price needs a lowest one that isn't above it", () => {
    expect(refused({ priceMax: "12" })).toEqual({ priceMin: "missing" });
    expect(refused({ priceMin: "12", priceMax: "11,99" })).toEqual({
      priceMax: "belowLowest",
    });
  });

  test("a highest price that isn't one still needs a lowest one", () => {
    expect(refused({ priceMax: "abc" })).toEqual({
      priceMin: "missing",
      priceMax: "invalid",
    });
  });

  test.each([
    "abc",
    "-1",
    "7,505",
    "7,",
    ",5",
    "1e3",
    "0x10",
    "1 000",
    "1.000,50",
    "8-12",
    "8 €",
    "٣",
    "NaN",
    "Infinity",
    "\0",
    "8\0",
  ])("%j isn't a price", (typed) => {
    expect(refused({ priceMin: typed })).toEqual({ priceMin: "invalid" });
    expect(refused({ priceMin: "1", priceMax: typed })).toEqual({
      priceMax: "invalid",
    });
  });

  test.each(["1000000", "9".repeat(400)])("%s is too much", (typed) => {
    expect(refused({ priceMin: typed })).toEqual({ priceMin: "tooHigh" });
    expect(refused({ priceMin: "1", priceMax: typed })).toEqual({
      priceMax: "tooHigh",
    });
  });
});

describe("dates", () => {
  const tenDays = Array.from(
    { length: 10 },
    (_, index) => `2027-02-${index + 10} 11:00`,
  );

  test("summer time: 11:00 is 11:00 in Sofia in January and in July", () => {
    expect(performances(["2027-01-10 11:00", "2027-07-10 11:00"])).toEqual([
      { starts_at: "2027-01-10T09:00:00.000Z", ends_at: null },
      { starts_at: "2027-07-10T08:00:00.000Z", ends_at: null },
    ]);
  });

  test("ten are accepted, eleven are not", () => {
    expect(performances(tenDays)).toHaveLength(10);

    const eleven = [...tenDays, "2027-03-01 11:00"];
    expect(refused({ dates: eleven.map(row) })).toEqual({ dates: "tooMany" });
    expect(fieldMistakes.dates.tooMany).toContain("10");
  });

  test("empty rows don't count", () => {
    const rows = ["", ...tenDays, "", ""].map(row);
    rows[0].day = " ";

    expect(accepted({ dates: rows }).performances).toHaveLength(10);
  });

  test("at least one is needed", () => {
    expect(refused({ dates: [] })).toEqual({ dates: "missing" });
    expect(refused({ dates: [row(""), row("")] })).toEqual({
      dates: "missing",
    });
  });

  test("a mistake stays with its row, also after empty ones", () => {
    expect(
      refusedRows([
        "",
        "2027-01-10 11:00",
        "",
        "2027-01-11 -",
        "2026-12-01 11:00",
      ]),
    ).toEqual([null, null, null, "missingStart", "past"]);
  });

  test.each([
    ["2027-01-10 -", "missingStart"],
    ["2027-01-10 - 12:00", "missingStart"],
    ["- 11:00", "missingDay"],
    ["- - 12:00", "missingDay"],
    ["2027-02-29 11:00", "invalidDay"],
    ["2027-02-30 11:00", "invalidDay"],
    ["2027-13-01 11:00", "invalidDay"],
    ["2027-1-5 11:00", "invalidDay"],
    ["10.01.2027 11:00", "invalidDay"],
    ["+002027-01-10 11:00", "invalidDay"],
    ["\0 11:00", "invalidDay"],
    ["2027-01-10 24:00", "invalidTime"],
    ["2027-01-10 11:60", "invalidTime"],
    ["2027-01-10 9:00", "invalidTime"],
    ["2027-01-10 11:00:30", "invalidTime"],
    ["2027-01-10 11:00\0", "invalidTime"],
    ["2027-01-10 11:00 24:00", "invalidTime"],
    ["2027-01-10 11:00 \0", "invalidTime"],
    ["2027-01-10 11:00 11:00", "endNotAfterStart"],
    ["2027-01-10 11:00 10:59", "endNotAfterStart"],
    ["2027-01-10 22:00 00:00", "endNotAfterStart"],
    // A year typed with too few digits.
    ["0027-01-10 11:00", "past"],
    ["1943-05-01 11:00", "past"],
    ["2099-01-10 11:00", "tooFar"],
    // Skipped too, but choosing another time would not help.
    ["2026-03-29 03:30", "past"],
    ["2028-03-26 03:30", "tooFar"],
  ])("%j is refused as %s", (text, mistake) => {
    expect(refusedRows([text])).toEqual([mistake]);
  });

  test("a start is later than now", () => {
    expect(refusedRows(["2026-12-24 20:00"])).toEqual(["past"]);
    expect(performances(["2026-12-24 20:01"])).toHaveLength(1);
    expect(
      performances(["2026-12-24 20:00"], new Date(NOW.getTime() - 1)),
    ).toHaveLength(1);
  });

  test("a start is at most a year ahead", () => {
    expect(performances(["2027-12-24 20:00"])).toHaveLength(1);
    expect(refusedRows(["2027-12-24 20:01"])).toEqual(["tooFar"]);
    expect(refusedRows(["2027-12-25 00:00"])).toEqual(["tooFar"]);
  });

  test("a year after 29 February ends on 28 February, as in the database", () => {
    const leapDay = new Date("2028-02-29T10:00:00.000Z");

    expect(performances(["2029-02-28 12:00"], leapDay)).toHaveLength(1);
    expect(refusedRows(["2029-02-28 12:01"], leapDay)).toEqual(["tooFar"]);
    expect(refusedRows(["2029-03-01 11:00"], leapDay)).toEqual(["tooFar"]);
  });

  test("the later of two rows with the same start is refused", () => {
    expect(
      refusedRows(["2027-01-10 11:00", "", "2027-01-10 11:00 12:00"]),
    ).toEqual([null, null, "repeated"]);
    expect(refusedRows(["2027-01-10 11:00 10:00", "2027-01-10 11:00"])).toEqual(
      ["endNotAfterStart", "repeated"],
    );
    expect(performances(["2027-01-10 11:00", "2027-01-10 11:01"])).toHaveLength(
      2,
    );
  });

  test("a time that the clocks skip is refused", () => {
    expect(refusedRows(["2027-03-28 03:30"])).toEqual(["skippedTime"]);
    expect(refusedRows(["2027-03-28 02:00 03:30"])).toEqual(["skippedTime"]);
    expect(performances(["2027-03-28 02:30 04:00"])).toEqual([
      {
        starts_at: "2027-03-28T00:30:00.000Z",
        ends_at: "2027-03-28T01:00:00.000Z",
      },
    ]);
  });

  test("on the day with 25 hours an end is at most 24 hours later", () => {
    expect(performances(["2027-10-31 00:00 23:00"])).toEqual([
      {
        starts_at: "2027-10-30T21:00:00.000Z",
        ends_at: "2027-10-31T21:00:00.000Z",
      },
    ]);
    expect(refusedRows(["2027-10-31 00:00 23:01"])).toEqual(["tooLong"]);
    expect(dateMistakes.tooLong).toContain("24");
  });

  test("an end in the hour that comes twice is still after its start", () => {
    expect(performances(["2027-10-31 03:15 03:45"])).toEqual([
      {
        starts_at: "2027-10-31T00:15:00.000Z",
        ends_at: "2027-10-31T00:45:00.000Z",
      },
    ]);
    expect(refusedRows(["2027-10-31 03:45 03:15"])).toEqual([
      "endNotAfterStart",
    ]);
  });
});

describe("a moment in Sofia", () => {
  test.each([
    ["2027-01-10", "00:30", "2027-01-09T22:30:00.000Z"],
    ["2027-07-10", "23:59", "2027-07-10T20:59:00.000Z"],
    // The clocks go from 03:00 to 04:00.
    ["2027-03-28", "02:59", "2027-03-28T00:59:00.000Z"],
    ["2027-03-28", "04:00", "2027-03-28T01:00:00.000Z"],
    // The clocks go from 04:00 back to 03:00: the first of the two is meant.
    ["2027-10-31", "02:59", "2027-10-30T23:59:00.000Z"],
    ["2027-10-31", "03:00", "2027-10-31T00:00:00.000Z"],
    ["2027-10-31", "03:59", "2027-10-31T00:59:00.000Z"],
    ["2027-10-31", "04:00", "2027-10-31T02:00:00.000Z"],
  ])("%s %s is %s", (day, time, moment) => {
    expect(sofiaMoment(day, time)?.toISOString()).toBe(moment);
  });

  test.each([
    ["2027-03-28", "03:00"],
    ["2027-03-28", "03:30"],
    ["2027-03-28", "03:59"],
    ["2027-02-29", "11:00"],
    ["2027-01-10", "24:00"],
    ["2027-01-10", ""],
    ["", "11:00"],
  ])("%j %j doesn't exist", (day, time) => {
    expect(sofiaMoment(day, time)).toBeNull();
  });
});

test("every mistake has a sentence of its own in Bulgarian", () => {
  const sentences = [
    ...Object.values(fieldMistakes).flatMap((ofField) =>
      Object.values<string>(ofField),
    ),
    ...Object.values(dateMistakes),
  ];

  for (const sentence of sentences) {
    expect(sentence).toMatch(/^[А-Я].*\.$/);
  }
  expect(new Set(sentences).size).toBe(sentences.length);
  for (const field of ["priceMin", "priceMax"] as const) {
    expect(fieldMistakes[field].tooHigh).toContain("999 999,99 €");
    expect(fieldMistakes[field].invalid).toContain("най-много две цифри след");
  }
  for (const field of TEXTS) {
    // "Напишете го отново" could mean the character.
    expect(fieldMistakes[field].unreadable).toMatch(
      /Изтрийте този знак и опитайте отново\.$/,
    );
  }
  // An invisible character comes with a text that was pasted.
  for (const field of ["organiserUrl", "contactEmail"] as const) {
    expect(fieldMistakes[field].invalid).toContain("напишете го на ръка");
  }
  expect(fieldMistakes.contactEmail.notLatin).toContain("с латински букви");
});
