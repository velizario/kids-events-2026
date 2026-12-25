import type { RequestListener } from "node:http";

import { type HTMLElement, parse } from "node-html-parser";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";

import { sofiaDay } from "../app/domain/event-details";
import { AREAS, CATEGORIES } from "../app/domain/event-filters";
import { TRAP_FIELD } from "../app/domain/submission-fields";
import {
  dateMistakes,
  fieldMistakes,
  formatDay,
  submissionNotices,
} from "../app/texts/bg";
import { startApp } from "./app-server";

// Runs the real app. Only sending may ask the database, and only a failure may
// be logged: a test that causes either takes it out of its list.
let app: Awaited<ReturnType<typeof startApp>>;
let address: string;

beforeAll(async () => {
  app = await startApp();
  address = `${app.siteUrl}submit-event`;
}, 60_000);

beforeEach(() => app.reset());

afterEach(() => {
  expect(app.database.calls).toEqual([]);
  // Such as an error while a page is made.
  expect(app.logged.filter((line) => /error/i.test(line))).toEqual([]);
});

afterAll(() => app?.stop());

/** The app uses the real clock, so the dates are counted from today. */
const inDays = (days: number) =>
  sofiaDay(new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString());

/** What a clock in Sofia shows at a moment, as `2027-01-10 11:00`. */
const sofiaClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Sofia",
  dateStyle: "short",
  timeStyle: "short",
});

/** The moment in UTC at which it is this day and time in Sofia. */
const sofiaMoment = (day: string, time: string) =>
  ["+02:00", "+03:00"]
    .map((offset) => new Date(`${day}T${time}:00${offset}`))
    .find((moment) => sofiaClock.format(moment) === `${day} ${time}`)!
    .toISOString();

/** What the form sends, field by field; a name can come more than once. */
type Sent = Record<string, string | string[]>;

const VALID: Sent = {
  title: "Ателие за маски",
  category: "workshop",
  description: "Децата правят маски.\r\nНосете ножици.",
  day: inDays(30),
  start: "11:00",
  end: "",
  venue: "Работилница Пример",
  address: "ул. Примерна 1",
  area: "",
  ageMin: "4",
  ageMax: "",
  priceMin: "",
  priceMax: "",
  organiser: "Клуб Пример",
  organiserUrl: "",
  contactEmail: "sender@example.test",
};

const EVERYTHING = {
  ...VALID,
  area: "krasna-polyana",
  ageMax: "7",
  priceMin: "8",
  priceMax: "12",
  organiserUrl: "https://example.test/maski?a=1&b=2",
  day: [inDays(31), "", inDays(30)],
  start: ["10:30", "", "11:00"],
  end: ["", "", "12:15"],
} satisfies Sent;

/** Fields for so many dates, each at a minute of its own. */
const dates = (count: number): Sent => ({
  day: Array(count).fill(inDays(30)),
  start: Array.from({ length: count }, (_, i) => `11:${String(i % 60).padStart(2, "0")}`),
  end: Array(count).fill(""),
});

const encode = (sent: Sent) =>
  new URLSearchParams(
    Object.entries(sent).flatMap(([name, value]) =>
      [value].flat().map((one): [string, string] => [name, one]),
    ),
  );

async function answer(body: RequestInit["body"], init: RequestInit = {}) {
  const response = await fetch(address, { method: "POST", body, ...init });
  return {
    status: response.status,
    cached: response.headers.get("cache-control"),
    page: parse(await response.text()),
  };
}

const post = (intent: string, changes: Sent = {}) =>
  answer(encode({ ...VALID, ...changes, intent }));

/**
 * What the page would send again, read as a browser reads its fields. The trap
 * is left out, because nobody types in it.
 */
function carried(page: HTMLElement): Sent {
  const found: Record<string, string[]> = {};
  for (const field of page.querySelectorAll("form [name]")) {
    if (field.tagName === "BUTTON") continue;
    if (field.getAttribute("name") === TRAP_FIELD) continue;
    if (
      field.getAttribute("type") === "checkbox" &&
      !field.hasAttribute("checked")
    ) {
      continue;
    }
    const value =
      field.tagName === "TEXTAREA"
        ? field.text
        : field.tagName === "SELECT"
          ? (field.querySelector("option[selected]")?.getAttribute("value") ??
            "")
          : (field.getAttribute("value") ?? "");
    (found[field.getAttribute("name")!] ??= []).push(value);
  }
  return Object.fromEntries(
    Object.entries(found).map(([name, values]) => [
      name,
      values.length === 1 ? values[0] : values,
    ]),
  );
}

const control = (page: HTMLElement, name: string, index = 0) =>
  page.querySelectorAll(`form [name=${name}]`)[index];

/** The texts that a screen reader reads with a field. */
const described = (page: HTMLElement, field: HTMLElement) =>
  (field.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .filter(Boolean)
    .map((id) => page.getElementById(id)!.text);

/** The list above the form: each text, and the name of the field it leads to. */
const listed = (page: HTMLElement) =>
  page.querySelectorAll("#mistakes a").map((link) => [
    link.text,
    page
      .getElementById(link.getAttribute("href")!.replace(/^#/, ""))!
      .getAttribute("name"),
  ]);

const invalid = (page: HTMLElement) =>
  page
    .querySelectorAll("[aria-invalid=true]")
    .map((field) => field.getAttribute("name"));

const buttons = (page: HTMLElement) =>
  page.querySelectorAll("button").map((button) => button.getAttribute("value"));

const heading = (page: HTMLElement) => page.querySelector("h1")?.text;

describe("the empty form", () => {
  let page: HTMLElement;
  beforeEach(async () => {
    const response = await fetch(address);
    expect(response.status).toBe(200);
    page = parse(await response.text());
  });

  test("has nothing filled in, and one row for a date", () => {
    const empty = Object.keys(VALID).map((name) => [name, ""]);
    expect(carried(page)).toEqual(Object.fromEntries(empty));
    expect(page.querySelectorAll("[aria-invalid]")).toEqual([]);
    expect(page.getElementById("mistakes")).toBeNull();
  });

  test("names each field, and says whether it is required", () => {
    const fields = page
      .querySelectorAll("form [name]")
      .filter(
        (field) =>
          field.tagName !== "BUTTON" &&
          field.getAttribute("name") !== TRAP_FIELD,
      );
    const labels = Object.fromEntries(
      fields.map((field) => [
        field.getAttribute("name"),
        page.querySelector(`label[for=${field.id}]`)?.text,
      ]),
    );

    expect(labels).toEqual({
      title: "Заглавие (задължително)",
      category: "Вид (задължително)",
      description: "Описание (задължително)",
      day: "Ден (задължително)",
      start: "Начало (задължително)",
      end: "Край (по избор)",
      venue: "Място (задължително)",
      address: "Адрес (задължително)",
      area: "Район (по избор)",
      ageMin: "Най-малка възраст (задължително)",
      ageMax: "Най-голяма възраст (по избор)",
      free: "Безплатно (по избор)",
      priceMin: "Цена или най-ниска цена, в евро (по избор)",
      priceMax: "Най-висока цена, в евро (по избор)",
      organiser: "Име на организатора (задължително)",
      organiserUrl: "Сайт на организатора (по избор)",
      contactEmail: "Вашият имейл (задължително)",
    });
  });

  test("offers every category and district", () => {
    const values = (name: string) =>
      control(page, name)
        .querySelectorAll("option")
        .map((option) => option.getAttribute("value"));

    expect(values("category")).toEqual(["", ...CATEGORIES]);
    expect(values("area")).toEqual(["", ...AREAS]);
  });

  test("says what becomes public, and asks for nothing about children", () => {
    expect(page.querySelector("main")!.text).toContain(
      "Събитието става публично едва след като го одобрим.",
    );
    expect(page.querySelector("main")!.text).toContain(
      "Не пишете лични данни на деца",
    );
  });

  test("says what a used row of dates needs", () => {
    expect(page.querySelector("main")!.text).toContain(
      "За всяка дата са нужни ден и начален час.",
    );
  });

  test("says at the email field what it is used for, as the notice does", () => {
    expect(described(page, control(page, "contactEmail"))).toEqual([
      "Няма да го публикуваме. Използваме го само за това събитие.",
    ]);
  });

  test("links to the privacy notice right after the email field", () => {
    const link = page.querySelector("form a[href='/privacy']")!;

    expect(link.text).toBe(
      "Какво правим с личните ви данни (отваря се в нов раздел)",
    );
    // In this tab, following it would lose what was typed.
    expect(link.getAttribute("target")).toBe("_blank");
    const stops = page
      .querySelectorAll("form :is(a, input, button)")
      .map((stop) => stop.getAttribute("name") ?? stop.getAttribute("href"));
    expect(stops.slice(-4)).toEqual([
      "contactEmail",
      "/privacy",
      "/terms",
      "intent",
    ]);
  });

  test("leaves checking to the site, and cuts nothing off", () => {
    const form = page.querySelector("form")!;
    expect(form.getAttribute("method")).toBe("post");
    expect(form.hasAttribute("novalidate")).toBe(true);
    // It would count an emoji twice.
    expect(form.querySelectorAll("[maxlength]")).toEqual([]);
  });
});

describe("mistakes", () => {
  test.each([
    ["preview", "invalid", "a,b@example.test"],
    ["send", "invalid", "a,b@example.test"],
    // The first letter is Cyrillic and looks the same.
    ["preview", "notLatin", "\u0430nna@example.test"],
  ] as const)(
    "an email that nothing can be sent to is refused: %s, %s",
    async (intent, mistake, contactEmail) => {
      const changes = { ...EVERYTHING, contactEmail };
      const { status, page } = await post(intent, changes);

      expect(status).toBe(422);
      expect(listed(page)).toEqual([
        [fieldMistakes.contactEmail[mistake], "contactEmail"],
      ]);
      expect(carried(page)).toEqual(changes);
      expect(app.database.calls).toEqual([]);
    },
  );

  test("two mistakes are explained, and everything else is kept", async () => {
    const changes = { ...EVERYTHING, title: "", contactEmail: "sender@" };
    const { status, page } = await post("preview", changes);

    expect(status).toBe(422);
    expect(listed(page)).toEqual([
      [fieldMistakes.title.missing, "title"],
      [fieldMistakes.contactEmail.invalid, "contactEmail"],
    ]);
    expect(invalid(page)).toEqual(["title", "contactEmail"]);
    expect(described(page, control(page, "title"))).toContain(
      fieldMistakes.title.missing,
    );
    expect(described(page, control(page, "contactEmail"))).toContain(
      fieldMistakes.contactEmail.invalid,
    );
    expect(carried(page)).toEqual(changes);
    // Without scripts this is what gives it the focus.
    expect(page.querySelectorAll("[autofocus]").map(({ id }) => id)).toEqual([
      "mistakes",
    ]);
    expect(page.querySelector("title")!.text).toContain("Грешки");
  });

  test("with nothing filled in, each field has its mistake in its order", async () => {
    const { status, page } = await answer(
      encode({ intent: "preview", free: "yes", priceMin: "x" }),
    );

    expect(status).toBe(422);
    expect(listed(page).map(([, name]) => name)).toEqual([
      "title",
      "category",
      "description",
      "day",
      "venue",
      "address",
      "ageMin",
      "free",
      "organiser",
      "contactEmail",
    ]);
    expect(invalid(page)).toEqual(listed(page).map(([, name]) => name));
    expect(described(page, control(page, "day"))).toContain(
      fieldMistakes.dates.missing,
    );
    expect(carried(page)).toMatchObject({ free: "yes", priceMin: "x" });
  });

  test("the mistake of a date is beside its row, at the part that is wrong", async () => {
    const rows = [
      [inDays(30), "11:00", ""],
      [inDays(30), "", ""],
      ["", "", ""],
      [inDays(30), "12:00", "11:30"],
      [inDays(-1), "11:00", ""],
      [inDays(30), "13:00", "25:00"],
      [inDays(30), "7 часа", ""],
    ];
    const column = (index: number) => rows.map((row) => row[index]);
    const { page } = await post("preview", {
      day: column(0),
      start: column(1),
      end: column(2),
    });

    expect(listed(page)).toEqual([
      [`Дата 2: ${dateMistakes.missingStart}`, "start"],
      [`Дата 4: ${dateMistakes.endNotAfterStart}`, "end"],
      [`Дата 5: ${dateMistakes.past}`, "day"],
      [`Дата 6: ${dateMistakes.invalidTime}`, "end"],
      [`Дата 7: ${dateMistakes.invalidTime}`, "start"],
    ]);
    expect(invalid(page)).toEqual(["start", "end", "day", "end", "start"]);
    expect(described(page, control(page, "start", 1))).toEqual([
      dateMistakes.missingStart,
    ]);
    expect(described(page, control(page, "start", 0))).toEqual([]);
  });

  test("a date or time that a browser's own field can't show is kept as text", async () => {
    const { page } = await post("preview", {
      day: [inDays(-1), "2027-02-30"],
      start: ["11:00", "7 часа"],
      end: ["", "12:00"],
    });
    const types = (name: string) =>
      page
        .querySelectorAll(`form [name=${name}]`)
        .map((field) => field.getAttribute("type"));

    expect(carried(page).day).toEqual([inDays(-1), "2027-02-30"]);
    expect(types("day")).toEqual(["date", "text"]);
    expect(types("start")).toEqual(["time", "text"]);
    expect(types("end")).toEqual(["time", "time"]);
  });

  test.each([
    ["category", "cinema"],
    ["area", "Лозенец"],
    ["ageMin", "13"],
    ["ageMax", "-1"],
  ] as const)("%s %j isn't offered, so it is refused", async (name, value) => {
    const { status, page } = await post("preview", { [name]: value });

    expect(status).toBe(422);
    expect(listed(page)).toEqual([
      [(fieldMistakes[name] as { unknown: string }).unknown, name],
    ]);
  });
});

describe("dates", () => {
  test("another row is added without checking anything", async () => {
    const changes = { ...EVERYTHING, title: "", contactEmail: "sender@" };
    const { status, page } = await post("add-date", changes);

    expect(status).toBe(200);
    expect(carried(page)).toEqual({
      ...changes,
      day: [...changes.day, ""],
      start: [...changes.start, ""],
      end: [...changes.end, ""],
    });
    expect(page.querySelectorAll("[aria-invalid]")).toEqual([]);
    expect(page.querySelectorAll("[autofocus]")).toEqual([
      control(page, "day", 3),
    ]);
  });

  test("there are at most ten rows", async () => {
    const tenth = await post("add-date", dates(9));
    expect(carried(tenth.page).day).toHaveLength(10);
    expect(buttons(tenth.page)).not.toContain("add-date");

    const eleventh = await post("add-date", dates(10));
    expect(carried(eleventh.page).day).toHaveLength(10);

    expect(buttons((await post("add-date", dates(8))).page)).toContain(
      "add-date",
    );
  });

  test("ten dates are accepted", async () => {
    expect((await post("preview", dates(10))).status).toBe(200);
  });

  test.each([11, 12, 1500])(
    "%i dates are refused, and the page stays short",
    async (count) => {
      const { status, page } = await post("preview", dates(count));

      expect(status).toBe(422);
      expect(listed(page)).toEqual([[fieldMistakes.dates.tooMany, "day"]]);
      expect(carried(page).day).toHaveLength(11);
    },
  );

  test("a date after many empty rows isn't lost", async () => {
    const empty = Array(20).fill("");
    const { status, page } = await post("preview", {
      day: [...empty, inDays(30)],
      start: [...empty, "11:00"],
      end: [...empty, ""],
    });

    expect(status).toBe(200);
    expect(carried(page).day).toBe(inDays(30));
  });
});

describe("the preview", () => {
  test("shows the event as its page will, and the email apart from it", async () => {
    const { status, page } = await post("preview", EVERYTHING);

    expect(status).toBe(200);
    expect(heading(page)).toBe("Ателие за маски");
    const event = page.querySelector("article")!;
    for (const text of [
      "4–7 г.",
      "Работилница Пример",
      "ул. Примерна 1",
      "Красна поляна",
      "8–12 €",
      "организатор: Клуб Пример",
      "Децата правят маски.\nНосете ножици.",
    ]) {
      expect(event.text).toContain(text);
    }
    // By time, as on the event's page, and not in the order of the form.
    const now = new Date().toISOString();
    expect(event.querySelectorAll("h3").map(({ text }) => text)).toEqual([
      formatDay(inDays(30), now),
      formatDay(inDays(31), now),
    ]);
    expect(event.text).toContain("11:00–12:15");
    expect(event.text).not.toContain("sender@example.test");

    const box = page.getElementById("preview")!;
    expect(box.text).toContain("sender@example.test");
    expect(box.text).toContain("няма да е публичен");
    expect(page.querySelector("title")!.text).toContain("Преглед");
    expect(page.querySelectorAll("[autofocus]").map(({ text }) => text)).toEqual(
      [box.querySelector("h2")!.text],
    );
  });

  test("Sender looks at the preview: all five days are in view", async () => {
    const { page } = await post("preview", {
      ...EVERYTHING,
      day: [30, 31, 32, 33, 34].map(inDays),
      start: Array(5).fill("11:00"),
      end: Array(5).fill(""),
    });

    const event = page.querySelector("article")!;
    expect(event.querySelectorAll("h3")).toHaveLength(5);
    expect(event.querySelector("details")).toBeNull();
  });

  test("has only links that a parent can use, and a way back to the form", async () => {
    const { page } = await post("preview", EVERYTHING);

    expect(page.querySelectorAll("a").map(({ text }) => text)).toEqual([
      "Детски събития в София (отваря се в нов раздел)",
      "Упътване (отваря се в нов раздел)",
      "Към сайта на организатора (отваря се в нов раздел)",
    ]);
    // Coming back from another page could give an empty form.
    expect(
      page.querySelectorAll("a").map((link) => link.getAttribute("target")),
    ).toEqual(["_blank", "_blank", "_blank"]);
    expect(buttons(page)).toEqual(["send", "edit"]);
  });

  test.each([
    [{ priceMin: "7,50" }, "7,50 €"],
    [{ priceMin: "8", priceMax: "12" }, "8–12 €"],
    [{ free: "yes" }, "Безплатно"],
    [{}, "цена: не е посочена"],
  ])("the price %j is shown as %s", async (price, text) => {
    const { page } = await post("preview", price as Sent);

    expect(page.querySelectorAll("article p").map((p) => p.text)).toContain(
      text,
    );
  });

  test("carries everything, and going back shows it again", async () => {
    const changes = { ...EVERYTHING, title: " <b>\"Маски\" & още</b> " };
    const preview = await post("preview", changes);
    expect(carried(preview.page)).toEqual(changes);

    const form = await answer(
      encode({ ...carried(preview.page), intent: "edit" }),
    );

    expect(form.status).toBe(200);
    expect(carried(form.page)).toEqual(changes);
    expect(form.page.querySelectorAll("[aria-invalid]")).toEqual([]);
    expect(
      form.page.querySelectorAll("[autofocus]").map(({ tagName }) => tagName),
    ).toEqual(["H1"]);
  });

  test("a chosen free entry comes back too", async () => {
    const preview = await post("preview", { free: "yes" });
    expect(carried(preview.page).free).toBe("yes");
    const form = await post("edit", carried(preview.page));
    expect(carried(form.page).free).toBe("yes");
  });

  test.each([
    "<script>window.ran = true</script>",
    // It could also end the script in which React gets the answer.
    "</script><script>window.ran = true</script>",
  ])("page code is shown as text: %s", async (description) => {
    const { page } = await post("preview", { description });

    expect(
      page.querySelectorAll("article p").map((p) => p.text),
    ).toContain(description);
    expect(page.querySelector("article script")).toBeNull();
    const scripts = page.querySelectorAll("script").map((s) => s.innerHTML);
    expect(scripts.join()).not.toContain("<script");
    expect(scripts.filter((s) => s.startsWith("window.ran"))).toEqual([]);
  });
});

describe("any request gets a proper answer", () => {
  test.each(["preview", "add-date", "edit"])(
    "%s isn't cached",
    async (intent) => {
      expect((await post(intent)).cached).toBe("no-store");
      expect((await post(intent, { title: "" })).cached).toBe("no-store");
    },
  );

  test("the answer for a page with scripts isn't cached either", async () => {
    for (const [body, status] of [
      [encode({ ...VALID, intent: "preview" }), 200],
      [encode({ intent: "preview" }), 422],
      ["x".repeat(64 * 1024 + 1), 413],
    ] as const) {
      const response = await fetch(`${address}.data`, { method: "POST", body });
      expect(response.status).toBe(status);
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
  });

  test.each(["store", "", "toString"])(
    "the unknown intent %j is a check, like the preview",
    async (intent) => {
      expect(buttons((await post(intent)).page)).toEqual(["send", "edit"]);
      expect((await post(intent, { title: "" })).status).toBe(422);
    },
  );

  test("missing, repeated and unknown fields", async () => {
    expect((await answer("")).status).toBe(422);
    expect((await answer("intent=edit")).status).toBe(200);
    expect((await answer("intent=add-date&day=x&day=y&end=z")).status).toBe(200);

    const repeated = await post("preview", { title: ["Първо", "Второ"], x: "1" });
    expect(repeated.status).toBe(200);
    expect(heading(repeated.page)).toBe("Първо");
  });

  test("a form with a file, or something that isn't a form", async () => {
    const files = new FormData();
    files.set("intent", "preview");
    files.set("title", new Blob(["x"]), "x.txt");

    expect((await answer(files)).status).toBe(422);
    expect(
      (
        await answer("{", { headers: { "Content-Type": "application/json" } })
      ).status,
    ).toBe(422);
  });

  test("another site can't send the form", async () => {
    const init = { headers: { Origin: "https://example.test" } };

    expect((await answer(encode(VALID), init)).status).toBe(400);
    // React Router says why.
    expect(app.logged.splice(0).join()).toContain("does not match `origin`");
  });
});

describe("far too much data", () => {
  const LIMIT = 64 * 1024;
  /** A valid form of exactly so many bytes; the site ignores what fills it. */
  const ofSize = (bytes: number) => {
    const form = `${encode({ ...VALID, intent: "preview" })}&filler=`;
    return form.padEnd(bytes, "x");
  };
  /** Sent in parts, so without a Content-Length. */
  const inParts = (body: string) =>
    ({
      body: new Blob([body]).stream(),
      duplex: "half",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }) as RequestInit;

  test("64 kB is accepted", async () => {
    expect((await answer(ofSize(LIMIT))).status).toBe(200);
    const { body, ...init } = inParts(ofSize(LIMIT));
    expect((await answer(body, init)).status).toBe(200);
  });

  test("more is refused, with a way back to the form", async () => {
    const { body, ...init } = inParts(ofSize(LIMIT + 1));
    for (const refused of [
      await answer(ofSize(LIMIT + 1)),
      await answer(body, init),
    ]) {
      expect(refused.status).toBe(413);
      expect(refused.cached).toBe("no-store");
      expect(heading(refused.page)).toBe("Текстът е твърде дълъг");
      expect(refused.page.querySelector("main")!.text).toContain(
        "попълнете формуляра отново",
      );
      expect(
        refused.page
          .querySelectorAll("main a")
          .map((link) => [link.text, link.getAttribute("href")]),
      ).toEqual([["Към формуляра", "/submit-event"]]);
    }
  });
});

/** Sends the form, and gives the answer before a browser would follow it. */
async function send(
  changes: Sent = {},
  headers: Record<string, string> = {},
) {
  const response = await fetch(address, {
    method: "POST",
    body: encode({ ...VALID, ...changes, intent: "send" }),
    redirect: "manual",
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  return {
    status: response.status,
    location: response.headers.get("location"),
    cached: response.headers.get("cache-control"),
    page: parse(await response.text()),
  };
}

const RECEIVED = {
  status: 303,
  location: "/submit-event/sent",
  cached: "no-store",
};

/** What the database was asked, which is then forgotten. */
const asked = () => app.database.calls.splice(0);

/** The form with everything still in it, and a notice that gets the focus. */
function expectFormWithNotice(
  page: HTMLElement,
  text: string,
  typed: Sent = VALID,
) {
  expect(heading(page)).toBe("Изпратете събитие");
  expect(page.getElementById("notice")!.text).toBe(text);
  expect(page.querySelectorAll("[autofocus]").map(({ id }) => id)).toEqual([
    "notice",
  ]);
  expect(page.querySelector("title")!.text).toMatch(/^Опитайте отново: /);
  expect(carried(page)).toEqual(typed);
  expect(control(page, TRAP_FIELD).getAttribute("value")).toBe("");
}

describe("sending", () => {
  test("a valid event is stored once, and the sender goes to the confirmation", async () => {
    expect(await send(EVERYTHING)).toMatchObject(RECEIVED);

    expect(asked()).toEqual([
      {
        path: "/rest/v1/rpc/submit_event",
        body: {
          submission: {
            title: "Ателие за маски",
            category: "workshop",
            description: "Децата правят маски.\nНосете ножици.",
            venue: "Работилница Пример",
            address: "ул. Примерна 1",
            area: "Красна поляна",
            age_min: 4,
            age_max: 7,
            price_min: 8,
            price_max: 12,
            organiser: "Клуб Пример",
            organiser_url: "https://example.test/maski?a=1&b=2",
            contact_email: "sender@example.test",
            performances: [
              {
                starts_at: sofiaMoment(EVERYTHING.day[0], "10:30"),
                ends_at: null,
              },
              {
                starts_at: sofiaMoment(EVERYTHING.day[2], "11:00"),
                ends_at: sofiaMoment(EVERYTHING.day[2], "12:15"),
              },
            ],
          },
        },
      },
    ]);
  });

  test("the same event sent twice at once is stored once, with the same answer", async () => {
    const answers = await Promise.all([send(), send()]);

    expect(answers[0]).toMatchObject(RECEIVED);
    expect(answers[1]).toMatchObject(RECEIVED);
    expect(asked()).toHaveLength(2);
    expect(app.database.submissions).toHaveLength(1);
  });

  test("a preview left open too long: the form explains the date", async () => {
    const changes = { ...VALID, day: inDays(-1) };
    const { status, page } = await send(changes);

    expect(status).toBe(422);
    expect(listed(page)).toEqual([[`Дата 1: ${dateMistakes.past}`, "day"]]);
    expect(carried(page)).toEqual(changes);
  });

  test("the confirmation promises no more than approval, and leads on", async () => {
    const response = await fetch(`${address}/sent`);
    const page = parse(await response.text());
    const main = page.querySelector("main")!;

    expect(response.status).toBe(200);
    expect(heading(page)).toBe("Получихме събитието");
    expect(page.querySelector("title")!.text).toContain("Получихме събитието");
    expect(main.text).toContain("публично едва след като го одобрим");
    expect(main.text).not.toMatch(/имейл/i);
    expect(
      main
        .querySelectorAll("a")
        .map((link) => [link.text, link.getAttribute("href")]),
    ).toEqual([
      ["Към всички събития", "/"],
      ["Изпратете друго събитие", "/submit-event"],
    ]);
  });
});

describe("the trap", () => {
  test("people, screen readers and browsers leave it alone", async () => {
    const page = parse(await (await fetch(address)).text());
    const trap = control(page, TRAP_FIELD);

    expect(trap.getAttribute("type")).toBe("text");
    expect(trap.getAttribute("tabindex")).toBe("-1");
    expect(trap.getAttribute("aria-hidden")).toBe("true");
    expect(trap.getAttribute("autocomplete")).toBe("off");
    // For people whose browser shows the page without its styles.
    expect(page.querySelector(`label[for=${trap.id}]`)!.text).toBe(
      "Оставете това поле празно",
    );
  });

  test.each(["preview", "send"])(
    "filled in, %s gives the form again with everything else",
    async (intent) => {
      const { status, cached, page } = await post(intent, {
        ...EVERYTHING,
        [TRAP_FIELD]: "x",
      });

      expect(status).toBe(422);
      expect(cached).toBe("no-store");
      expectFormWithNotice(page, submissionNotices.trapFilled, EVERYTHING);
    },
  );
});

describe("when the event can't be stored", () => {
  /** Answers the next calls with this status and body. */
  const answerWith = (status: number, body: string) =>
    app.database.answerWith((_request, response) => {
      response.statusCode = status;
      response.setHeader("Content-Type", "application/json");
      response.end(body);
    });

  /** The log entries of failed sending, once there is one. */
  async function failures() {
    const found = () =>
      app.logged.filter((line) => line.includes("submission_failed"));
    await expect.poll(found, { timeout: 5_000 }).toHaveLength(1);
    return found();
  }

  /**
   * Nothing that was typed may be in any line of the log. Afterwards only the
   * entry of the failure is taken out, so that other errors are still noticed.
   */
  function expectNothingTypedInLog(typed: Sent) {
    const log = app.logged.join("\n");
    for (const name of [
      "title",
      "description",
      "venue",
      "address",
      "organiser",
      "contactEmail",
    ]) {
      // The log is JSON, which writes a line break in another way.
      for (const line of String(typed[name]).split("\r\n")) {
        expect(log).not.toContain(line);
      }
    }
    expect(log).not.toContain("example.test");
    const [day] = [typed.day].flat();
    const [start] = [typed.start].flat();
    expect(log).not.toContain(sofiaMoment(day, start));
    const entry = app.logged.findIndex((line) =>
      line.includes("submission_failed"),
    );
    app.logged.splice(entry, 1);
  }

  test("too many events within an hour", async () => {
    answerWith(200, '"too_many"');

    const { status, cached, page } = await send(EVERYTHING);

    expect(status).toBe(429);
    expect(cached).toBe("no-store");
    expectFormWithNotice(page, submissionNotices.tooMany, EVERYTHING);
    expect(page.getElementById("notice")!.text).toContain("след един час");
    expect(asked()).toHaveLength(1);
  });

  test("a database that can't be reached", async () => {
    const { status, cached, page } = await app.database.whileUnreachable(() =>
      send(EVERYTHING, { "cf-ray": "test-ray-1" }),
    );

    expect(status).toBe(503);
    expect(cached).toBe("no-store");
    expectFormWithNotice(page, submissionNotices.notConfirmed, EVERYTHING);
    const [entry] = await failures();
    expect(entry).toContain('"requestId":"test-ray-1"');
    expect(entry).toMatch(/"reason":"[^"]+"/);
    expectNothingTypedInLog(EVERYTHING);
  });

  test.each([
    ["never answers", () => {}],
    [
      "never finishes its answer",
      (_request, response) => {
        response.setHeader("Content-Type", "application/json");
        response.write('"stor');
      },
    ],
  ] satisfies [string, RequestListener][])(
    "a database that %s: 3 seconds are enough",
    async (_what, listener) => {
      app.database.answerWith(listener);
      const start = Date.now();

      const { status, page } = await send();

      expect(status).toBe(503);
      expect(Date.now() - start).toBeGreaterThan(2_500);
      expect(Date.now() - start).toBeLessThan(5_000);
      expectFormWithNotice(page, submissionNotices.notConfirmed);
      expect((await failures())[0]).toMatch(/timeout/i);
      expectNothingTypedInLog(VALID);
      expect(asked()).toHaveLength(1);
    },
    15_000,
  );

  test("details that the database refuses: its own message is the cause", async () => {
    answerWith(
      400,
      JSON.stringify({
        code: "22023",
        message: "Performance 1: starts_at must be later than now",
        details: "sender@example.test",
        hint: "sender@example.test",
      }),
    );

    const { status, page } = await send({}, { "cf-ray": "test-ray-2" });

    expect(status).toBe(503);
    expectFormWithNotice(page, submissionNotices.notConfirmed);
    expect((await failures())[0]).toContain(
      JSON.stringify({
        event: "submission_failed",
        requestId: "test-ray-2",
        code: "22023",
        reason: "Performance 1: starts_at must be later than now",
      }),
    );
    expectNothingTypedInLog(VALID);
    asked();
  });

  test.each([
    ["with a code", "23514", '"code":"23514"'],
    ["with an email as its code", "sender@example.test", "status 400"],
  ])(
    "any other error %s is logged without its texts",
    async (_what, code, logged) => {
      app.database.answerWith((_request, response) => {
        const { submission } = app.database.calls.at(-1)!.body;
        const row = `Failing row contains (${JSON.stringify(submission)})`;
        response.statusCode = 400;
        response.setHeader("Content-Type", "application/json");
        response.end(
          JSON.stringify({ code, message: row, details: row, hint: row }),
        );
      });

      expect((await send(EVERYTHING)).status).toBe(503);

      expect((await failures())[0]).toContain(logged);
      expectNothingTypedInLog(EVERYTHING);
      asked();
    },
  );

  test.each([
    [502, "<p>sender@example.test</p>"],
    [200, "<p>sender@example.test</p>"],
    [200, '"sender@example.test"'],
    [200, "null"],
    [200, '["stored"]'],
  ])(
    "an answer that isn't expected is a failure: %i %s",
    async (status, body) => {
      answerWith(status, body);

      expect((await send()).status).toBe(503);

      await failures();
      expectNothingTypedInLog(VALID);
      asked();
    },
  );
});
