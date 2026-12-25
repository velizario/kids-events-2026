import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";

import { submissionNotices, texts } from "../app/texts/bg";
import { myEventTexts } from "../app/texts/my-event-bg";
import { startApp } from "./app-server";
import { type Browser, signIn, startBrowser } from "./organiser-browser";
import type { ReviewRow } from "./stand-in-database";

// The form for changing one's own event.
let app: Awaited<ReturnType<typeof startApp>>;
let browser: Browser;
let event: ReviewRow;
const EMAIL = "ana@example.test";
const COOKIE = "__Host-organiser";
const ID = "5eed0000-0000-4000-8000-000000000001";
const PATH = `/my-events/${ID}/change`;

beforeAll(async () => {
  app = await startApp({ hasAccounts: true });
}, 60_000);
beforeEach(async () => {
  app.reset();
  browser = startBrowser(app.siteUrl);
  const performance = {
    starts_at: new Date(Date.now() + 30 * 86_400_000)
      .toISOString()
      .replace(/T.*/, "T09:00:00Z"),
    ends_at: null,
  };
  event = {
    event_id: ID,
    title: "Ателие за маски",
    category: "workshop",
    description: "Правим маски.",
    venue: "Работилница Пример",
    address: "ул. Примерна 1",
    area: "Лозенец",
    age_min: 4,
    age_max: null,
    price_min: null,
    price_max: null,
    organiser: "Клуб Пример",
    organiser_url: null,
    performances: [performance],
    last_performance: performance,
    checked_at: null,
    contact_email: EMAIL,
    decision: "approved",
    refusal_reason: null,
    is_over: false,
    is_published: true,
  };
  app.database.reviews.push(event);
  await signIn(browser, app.database.accounts, EMAIL);
});
afterAll(() => app?.stop());

type Page = Awaited<ReturnType<Browser["open"]>>["page"];
/** Every field as the browser would send it. */
function fieldsOf(page: Page): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const field of page.querySelectorAll("form [name]")) {
    const name = field.getAttribute("name")!;
    if (name === "intent") continue;
    if (field.tagName === "SELECT") {
      fields[name] =
        field.querySelector("option[selected]")?.getAttribute("value") ?? "";
    } else if (field.getAttribute("type") !== "checkbox") {
      fields[name] =
        field.tagName === "TEXTAREA"
          ? field.text
          : (field.getAttribute("value") ?? "");
    }
  }
  return fields;
}
const changes = () => app.database.reviews.filter((one) => one.changes);

test("New time: the form is filled in, then the preview, then it waits", async () => {
  const { status, page } = await browser.open(PATH);
  expect(status).toBe(200);
  expect(page.querySelector("h1")!.text).toBe(myEventTexts.changeTitle);
  const fields = fieldsOf(page);
  expect(fields).toMatchObject({
    title: "Ателие за маски",
    category: "workshop",
    area: "lozenets",
    ageMin: "4",
    contactEmail: EMAIL,
  });

  const changed = { ...fields, start: "15:30" };
  const preview = await browser.send(PATH, { intent: "preview", ...changed });
  expect(preview.status).toBe(200);
  expect(preview.page.querySelector("#preview")!.text).toContain(
    texts.previewHeading,
  );
  expect(preview.page.text).toContain("15:30");
  expect(changes()).toEqual([]);

  const { status: answered, location } = await browser.send(PATH, {
    intent: "send",
    ...fieldsOf(preview.page),
  });
  expect([answered, location]).toEqual([303, `/my-events/${ID}`]);
  expect(changes()).toMatchObject([{ decision: null, contact_email: EMAIL }]);
  expect(event.title).toBe("Ателие за маски");
  const after = await browser.open(`/my-events/${ID}`);
  expect(after.page.text).toContain(myEventTexts.changeWaits);
});

test("the preview has the drawing that the event keeps", async () => {
  const drawings = [];
  // Events with IDs in a row have different drawings.
  for (const id of [ID, ID.replace(/1$/, "2")]) {
    event.event_id = id;
    app.database.answerWithEvents([event]);
    const path = `/my-events/${id}/change`;
    const fields = fieldsOf((await browser.open(path)).page);
    const preview = await browser.send(path, { ...fields, intent: "preview" });
    const open = await browser.open(`/events/${id}`);
    const drawing = preview.page.querySelector("main img")?.getAttribute("src");
    expect(drawing).toContain("workshop");
    expect(open.page.querySelector("main img")!.getAttribute("src")).toBe(
      drawing,
    );
    drawings.push(drawing);
  }
  expect(drawings[0]).not.toBe(drawings[1]);
});

test("the site's name opens a new tab, so that nothing typed is lost", async () => {
  const { page } = await browser.open(PATH);
  const link = page.querySelector("header a")!;

  expect(link.getAttribute("href")).toBe("/");
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.text).toContain(texts.opensNewTab);
});

test("a mistake keeps what was typed", async () => {
  const fields = fieldsOf((await browser.open(PATH)).page);
  const { status, page } = await browser.send(PATH, {
    ...fields,
    intent: "send",
    title: "",
    venue: "Нова зала",
  });
  expect(status).toBe(422);
  expect(page.querySelector("#mistakes")).not.toBeNull();
  expect(fieldsOf(page)).toMatchObject({ title: "", venue: "Нова зала" });
  expect(changes()).toEqual([]);
});

describe("not possible", () => {
  test.each([
    ["waits", { decision: null, is_published: false }],
    ["was refused", { decision: "refused", is_published: false }],
    ["is cancelled", { is_cancelled: true }],
    ["is over", { is_over: true }],
  ] as [string, Partial<ReviewRow>][])(
    "an event that %s: what was typed stays, and nothing is stored",
    async (_name, state) => {
      const fields = fieldsOf((await browser.open(PATH)).page);
      Object.assign(event, state);
      expect((await browser.open(PATH)).location).toBe(`/my-events/${ID}`);
      const sent = await browser.send(PATH, { ...fields, intent: "send" });
      expect(sent.status).toBe(409);
      expect(sent.page.text).toContain(submissionNotices.notChangeable);
      expect(fieldsOf(sent.page)).toMatchObject({ venue: "Работилница Пример" });
      expect(changes()).toEqual([]);
    },
  );

  test("Second change: says that the first one waits, and keeps what was typed", async () => {
    const fields = { ...fieldsOf((await browser.open(PATH)).page), intent: "send" };
    await browser.send(PATH, fields);
    const second = await browser.send(PATH, { ...fields, title: "Друго" });
    expect(second.status).toBe(409);
    expect(second.page.text).toContain(submissionNotices.changeWaits);
    expect(fieldsOf(second.page).title).toBe("Друго");
    expect(changes()).toHaveLength(1);
    expect((await browser.open(PATH)).location).toBe(`/my-events/${ID}`);
  });

  test("Someone else: as if there were no such event", async () => {
    const fields = fieldsOf((await browser.open(PATH)).page);
    const bob = startBrowser(app.siteUrl);
    await signIn(bob, app.database.accounts, "bob@example.test");
    expect((await bob.open(PATH)).status).toBe(404);
    expect((await bob.send(PATH, { ...fields, intent: "send" })).status).toBe(
      404,
    );
    expect(changes()).toEqual([]);
  });

  test("Visitor: is led to signing in", async () => {
    browser.cookies.delete(COOKIE);
    expect((await browser.open(PATH)).location).toBe("/sign-in");
  });
});

describe("what was typed isn't lost", () => {
  const sendTyped = async () => {
    const fields = fieldsOf((await browser.open(PATH)).page);
    return () =>
      browser.send(PATH, { ...fields, intent: "send", title: "Ново име" });
  };

  test("too many events in an hour", async () => {
    const send = await sendTyped();
    app.database.answerChangesWith("too_many");
    const { status, page } = await send();
    expect(status).toBe(429);
    expect(page.text).toContain(submissionNotices.tooMany);
    expect(fieldsOf(page).title).toBe("Ново име");
  });

  test("the database can't be reached", async () => {
    const send = await sendTyped();
    const { status, page } = await app.database.whileUnreachable(send);
    expect(status).toBe(503);
    expect(page.text).toContain(submissionNotices.notConfirmed);
    expect(fieldsOf(page).title).toBe("Ново име");
    expect(app.logged.join("\n")).not.toMatch(/example\.test|eyJ|Ново име/);
  });

  test("the session has ended, here or elsewhere", async () => {
    const send = await sendTyped();
    app.database.accounts.endAll();
    for (let time = 0; time < 2; time++) {
      const { status, page } = await send();
      expect(status).toBe(401);
      expect(page.text).toContain(submissionNotices.signedOut);
      expect(fieldsOf(page).title).toBe("Ново име");
      expect(browser.cookies.has(COOKIE)).toBe(false);
    }
    expect(changes()).toEqual([]);
  });
});
