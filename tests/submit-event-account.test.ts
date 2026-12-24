import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";

import { sofiaDay } from "../app/domain/event-details";
import { accountTexts } from "../app/texts/accounts-bg";
import { texts } from "../app/texts/bg";
import { startApp } from "./app-server";
import { type Browser, signIn, startBrowser } from "./organiser-browser";

// Sending an event on a site where organisers can sign in.
let app: Awaited<ReturnType<typeof startApp>>;
let browser: Browser;
const EMAIL = "ana@example.test";
const COOKIE = "__Host-organiser";

beforeAll(async () => {
  app = await startApp({ hasAccounts: true });
}, 60_000);
beforeEach(() => {
  app.reset();
  browser = startBrowser(app.siteUrl);
});
afterAll(() => app?.stop());

const valid = (contactEmail: string) => ({
  title: "Ателие за маски",
  category: "workshop",
  description: "Децата правят маски.",
  day: sofiaDay(new Date(Date.now() + 30 * 86_400_000).toISOString()),
  start: "11:00",
  venue: "Работилница Пример",
  address: "ул. Примерна 1",
  ageMin: "4",
  organiser: "Клуб Пример",
  contactEmail,
});
const contact = (page: Awaited<ReturnType<Browser["open"]>>["page"]) =>
  page.querySelectorAll("[name=contactEmail]").map((field) => ({
    type: field.getAttribute("type"),
    value: field.getAttribute("value"),
  }));
const senders = () =>
  app.database.submissions.map((sent) => JSON.parse(sent).contact_email);

describe("signed in", () => {
  beforeEach(() => signIn(browser, app.database.accounts, EMAIL));

  test("the form shows the address and doesn't ask for it", async () => {
    const { page, headers } = await browser.open("/submit-event");
    expect(contact(page)).toEqual([{ type: "hidden", value: EMAIL }]);
    expect(page.querySelector("form")!.text).toContain(EMAIL);
    expect(headers.get("cache-control")).toBe("no-store");
  });

  test("the address stays through mistakes, another date and the preview", async () => {
    const mistakes = await browser.send("/submit-event", {
      intent: "preview",
      contactEmail: "",
    });
    expect(mistakes.status).toBe(422);
    expect(contact(mistakes.page)).toEqual([{ type: "hidden", value: EMAIL }]);
    expect(mistakes.page.querySelector("#mistakes")!.text).not.toContain(
      "имейл",
    );
    const preview = await browser.send("/submit-event", {
      intent: "preview",
      ...valid("other@example.test"),
    });
    expect(preview.page.querySelector("#preview")!.text).toContain(EMAIL);
  });

  test("Another address in the request: the account's is used, and the event waits", async () => {
    const { location } = await browser.send("/submit-event", {
      intent: "send",
      ...valid("other@example.test"),
    });
    expect(location).toBe("/submit-event/sent");
    expect(senders()).toEqual([EMAIL]);
    const { page } = await browser.open("/my-events");
    expect(page.querySelector("article h2")!.text).toBe("Ателие за маски");
  });

  test("Session ended meanwhile: sent with the address that the form showed", async () => {
    browser.cookies.delete(COOKIE);
    const { location } = await browser.send("/submit-event", {
      intent: "send",
      ...valid(EMAIL),
    });
    expect(location).toBe("/submit-event/sent");
    expect(senders()).toEqual([EMAIL]);
  });

  test("a session that can't be renewed now doesn't lose what was typed", async () => {
    app.database.accounts.setLifetime(10);
    await signIn(startBrowser(app.siteUrl), app.database.accounts, EMAIL);
    browser.cookies.clear();
    await signIn(browser, app.database.accounts, EMAIL);
    app.database.accounts.refuseWith(500, "unexpected_failure");
    const { location } = await browser.send("/submit-event", {
      intent: "send",
      ...valid(EMAIL),
    });
    expect(location).toBe("/submit-event/sent");
  });
});

test("without signing in, the form asks for the address and offers to sign in", async () => {
  const { page } = await browser.open("/submit-event");
  expect(contact(page)).toMatchObject([{ type: "email" }]);
  expect(page.querySelector('a[href="/sign-in"]')).not.toBeNull();
});

test.each(["/", "/submit-event/sent"])("%s leads to the events", async (path) => {
  const { page } = await browser.open(path);
  const link = page.querySelector('a[href="/my-events"]')!;
  expect(link.text).toBe(
    path === "/" ? accountTexts.forOrganisers : accountTexts.myEventsTitle,
  );
  expect(page.text).toContain(path === "/" ? texts.siteName : texts.sentTitle);
});
