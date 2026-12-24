import { parse } from "node-html-parser";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";

import { reportMistakes, reportNotices, reportTexts } from "../app/texts/report-bg";
import { startApp } from "./app-server";
import type { EventRow } from "./stand-in-database";
import { startStandInEmailService } from "./stand-in-email-service";

let app: Awaited<ReturnType<typeof startApp>>;
let service: Awaited<ReturnType<typeof startStandInEmailService>>;

const ID = "5eed0000-0000-4000-8000-000000000001";
const EVENT = `/events/${ID}`;
const PAGE = `${EVENT}/report`;
const START = "2099-01-09T08:30:00Z";
const event: EventRow = {
  event_id: ID,
  title: "Приказка за мечето",
  category: "theatre",
  area: null,
  age_min: null,
  age_max: null,
  price_min: null,
  price_max: null,
  description: null,
  venue: null,
  address: null,
  organiser: null,
  organiser_url: "https://organiser.example.test/",
  performances: [{ starts_at: START, ends_at: null }],
  last_performance: { starts_at: START, ends_at: null },
  checked_at: null,
};

beforeAll(async () => {
  service = await startStandInEmailService();
  app = await startApp({ emailSettings: service.settings, hasAccounts: true });
}, 60_000);
beforeEach(() => {
  app.reset();
  service.accept();
  service.requests.length = 0;
  app.database.answerWithEvents([event]);
});
afterAll(async () => {
  await app?.stop();
  await service?.stop();
});

async function open(path: string, fields?: Record<string, string>) {
  const response = await fetch(new URL(path, app.siteUrl), {
    redirect: "manual",
    ...(fields && { method: "POST", body: new URLSearchParams(fields) }),
  });
  return {
    status: response.status,
    location: response.headers.get("location"),
    page: parse(await response.text()),
  };
}

const stored = () => app.database.reports.map(({ due }) => due);

describe("the form", () => {
  test("the event's page leads there, and it asks for no address", async () => {
    const event = await open(EVENT);
    expect(event.page.querySelector(`a[href="${PAGE}"]`)!.text).toBe(
      reportTexts.link,
    );
    const { status, page } = await open(PAGE);
    expect(status).toBe(200);
    expect(page.querySelector("h1")!.text).toBe(reportTexts.title);
    expect(page.text).toContain("Приказка за мечето");
    expect(page.text).toContain(reportTexts.noPersonalData);
    expect(
      page
        .querySelectorAll("main :is(input:not([aria-hidden]), select, textarea)")
        .map((control) => control.getAttribute("name")),
    ).toEqual(["kind", "message"]);
  });

  test("Wrong time: it is stored, and the page thanks and leads back", async () => {
    const sent = await open(PAGE, { kind: "time", message: "  Започва в 11 " });
    expect(sent.status).toBe(303);
    expect(sent.location).toBe(`${PAGE}/sent`);
    expect(stored()).toMatchObject([
      { event_id: ID, problem: "time", message: "Започва в 11" },
    ]);
    const { status, page } = await open(sent.location!);
    expect(status).toBe(200);
    expect(page.querySelector("h1")!.text).toBe(reportTexts.sentTitle);
    expect(page.querySelector(`a[href="${EVENT}"]`)).not.toBeNull();
  });

  test("a report without a text has none", async () => {
    await open(PAGE, { kind: "cancelled", message: " \n " });
    expect(stored()).toMatchObject([{ message: null }]);
  });

  test("Nothing chosen, or too long: it says what to correct and keeps the text", async () => {
    const long = "я".repeat(501);
    for (const [fields, told] of [
      [{ kind: "", message: "Кратко" }, reportMistakes.kind.missing],
      [{ kind: "x", message: "Кратко" }, reportMistakes.kind.missing],
      [{ kind: "price", message: long }, reportMistakes.message.tooLong],
    ] as const) {
      const { status, page } = await open(PAGE, fields);
      expect(status).toBe(422);
      expect(page.text).toContain(told);
      expect(page.querySelector("textarea")!.text.trim()).toBe(fields.message);
    }
    const { page } = await open(PAGE, { kind: "price", message: long });
    expect(
      page.querySelector("option[selected]")!.getAttribute("value"),
    ).toBe("price");
    expect(stored()).toEqual([]);
  });

  test("a filled trap or a request that is too large stores nothing", async () => {
    const trap = (await open(PAGE)).page
      .querySelector("input[aria-hidden]")!
      .getAttribute("name")!;
    const filled = await open(PAGE, { kind: "time", message: "x", [trap]: "x" });
    expect(filled.status).toBe(422);
    expect(filled.page.text).toContain(reportNotices.trapFilled);
    const large = await open(PAGE, { kind: "time", message: "x".repeat(70_000) });
    expect(large.status).toBe(413);
    expect(stored()).toEqual([]);
  });

  test("Event isn't public: there is no such page", async () => {
    app.database.answerWithEvents([]);
    expect((await open(PAGE)).status).toBe(404);
    expect((await open(PAGE, { kind: "time" })).status).toBe(404);
    expect((await open("/events/x/report")).status).toBe(404);
    expect(stored()).toEqual([]);
  });

  test("Too many in an hour: the page asks to try later", async () => {
    app.database.answerReportsWith("too_many");
    const { status, page } = await open(PAGE, { kind: "time", message: "Тест" });
    expect(status).toBe(429);
    expect(page.text).toContain(reportNotices.tooMany);
    expect(page.querySelector("textarea")!.text.trim()).toBe("Тест");
  });

  test("Database can't be reached: it says so and keeps the text", async () => {
    const { status, page } = await app.database.whileUnreachable(() =>
      open(PAGE, { kind: "time", message: "Тайна бележка" }),
    );
    expect(status).toBe(503);
    expect(page.text).toContain(reportNotices.notConfirmed);
    expect(page.querySelector("textarea")!.text.trim()).toBe("Тайна бележка");
    expect(app.logged.join("\n")).toContain("report_failed");
    expect(app.logged.join("\n")).not.toContain("Тайна");
  });
});

describe("the email to the admin", () => {
  test("New report: one email with the text and the ways to check it", async () => {
    await open(PAGE, { kind: "time", message: "Започва в 11" });
    await expect.poll(() => service.requests.length).toBe(1);
    const { email } = service.requests[0];
    expect(email.to).toEqual([service.settings.ADMIN_EMAIL]);
    expect(email.subject).toBe("Съобщение за грешка: Приказка за мечето");
    for (const part of [
      reportTexts.kinds.time,
      "Започва в 11",
      `${service.settings.SITE_URL}${EVENT}`,
      `${service.settings.SITE_URL}/admin/events/${ID}`,
      "https://organiser.example.test/",
    ]) {
      expect(email.text).toContain(part);
    }
    await expect.poll(() => app.database.reports[0].isSent).toBe(true);
  });

  test("Email service fails: the schedule tries again", async () => {
    service.refuseWith(500);
    await open(PAGE, { kind: "time" });
    await expect
      .poll(() => app.database.reports[0]?.problem)
      .toBe("status_500");
    service.accept();
    app.database.endPauses();
    await (await fetch(new URL("/cdn-cgi/handler/scheduled", app.siteUrl))).text();
    expect(app.database.reports[0].isSent).toBe(true);
  });
});
