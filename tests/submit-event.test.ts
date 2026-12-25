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
import { TRAP_FIELD } from "../app/domain/submission-fields";
import {
  fieldMistakes,
  formatDay,
  submissionNotices,
  texts,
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
      ["checkbox", "radio"].includes(field.getAttribute("type") ?? "") &&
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

const heading = (page: HTMLElement) => page.querySelector("h1")?.text;

/** The name of a field, or of the choices in a group. */
const nameOf = (field: HTMLElement) =>
  (field.tagName === "FIELDSET"
    ? field.querySelector("input")!
    : field
  ).getAttribute("name");

/** What a screen reader announces as required. */
const announcedAsRequired = (page: HTMLElement) =>
  page.querySelectorAll("form [aria-required=true]").map(nameOf);

/** The fields and groups whose label has the star. */
const starred = (page: HTMLElement) =>
  page
    .querySelectorAll("form :is(label, legend)")
    .filter((label) => label.text.includes("*"))
    .map((label) =>
      nameOf(
        label.tagName === "LEGEND"
          ? label.parentNode!
          : page.getElementById(label.getAttribute("for")!)!,
      ),
    );

const REQUIRED = [
  "title",
  "category",
  "description",
  "day",
  "start",
  "venue",
  "address",
  "ageMin",
  "organiser",
  "contactEmail",
];

describe("the empty form", () => {
  let page: HTMLElement;
  beforeEach(async () => {
    const response = await fetch(address);
    expect(response.status).toBe(200);
    page = parse(await response.text());
  });

  test("says what becomes public, and asks for nothing about children", () => {
    expect(page.querySelector("main")!.text).toContain(
      "Събитието става публично едва след като го одобрим.",
    );
    expect(page.querySelector("main")!.text).toContain(
      "Не пишете лични данни на деца",
    );
  });

  test("Required and optional: the star is explained first, and marks what is required", () => {
    const main = page.querySelector("main")!.innerHTML;
    const explanation = main.indexOf(texts.starExplanation.after);
    expect(explanation).toBeGreaterThan(-1);
    expect(explanation).toBeLessThan(main.indexOf("<label"));
    expect(announcedAsRequired(page)).toEqual(REQUIRED);
    expect(starred(page)).toEqual(REQUIRED);
  });

  test("Finding a part: the five parts follow each other", () => {
    expect(page.querySelectorAll("form h2").map(({ text }) => text)).toEqual([
      "Събитието",
      "Дати и часове",
      "Къде",
      "За кого и на каква цена",
      "Кой организира",
    ]);
  });

  test("the field for writing a kind is in the page from the server", () => {
    expect(page.getElementById("written-kind")).not.toBeNull();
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
});

describe("mistakes", () => {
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

  test("No kind chosen: explained at the choices, and the link leads there", async () => {
    const withoutKind = { ...VALID };
    delete withoutKind.category;
    const { status, page } = await answer(
      encode({ ...withoutKind, intent: "preview" }),
    );

    expect(status).toBe(422);
    expect(listed(page)).toEqual([[fieldMistakes.category.missing, "category"]]);
    const group = page.querySelector("form [role=radiogroup]")!;
    expect(group.getAttribute("aria-invalid")).toBe("true");
    expect(described(page, group)).toEqual([fieldMistakes.category.missing]);
    const link = page.querySelector("#mistakes a")!.getAttribute("href")!;
    expect(group.querySelector("input")!.id).toBe(link.replace(/^#/, ""));
    expect(carried(page)).toEqual(withoutKind);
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

  test("Second date: only the first one is required", async () => {
    const { page } = await post("add-date");

    expect(page.querySelectorAll("form [name=day]")).toHaveLength(2);
    expect(announcedAsRequired(page)).toEqual(REQUIRED);
    expect(starred(page)).toEqual(REQUIRED);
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

  test("Sending another: the first way on leads to the empty form", async () => {
    const open = async (path: string) =>
      parse(await (await fetch(new URL(path, address))).text());
    const ways = (await open(RECEIVED.location))
      .querySelectorAll("main a")
      .map((way) => [way.text, way.getAttribute("href")!]);

    expect(ways).toEqual([
      ["Изпратете друго събитие", "/submit-event"],
      ["Към всички събития", "/"],
    ]);
    const form = await open(ways[0][1]);
    expect(control(form, "title").getAttribute("value")).toBe("");
    expect(Object.values(carried(form)).join("")).toBe("");
  });
});

describe("the trap", () => {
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
