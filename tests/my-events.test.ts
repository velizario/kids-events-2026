import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import { accountTexts, eventStates } from "../app/texts/accounts-bg";
import { formatRefusalReason } from "../app/texts/bg";
import { startApp } from "./app-server";
import { type Browser, signIn, startBrowser } from "./organiser-browser";
import type { ReviewRow } from "./stand-in-database";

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
afterEach(() => {
  expect(app.logged.join("\n")).not.toMatch(/example\.test|eyJ/);
});
afterAll(() => app?.stop());

const inDays = (days: number) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
let count = 0;
/** An event that was sent from an address. */
function sent(changes: Partial<ReviewRow> = {}, days = 30): ReviewRow {
  const performance = { starts_at: inDays(days), ends_at: null };
  count += 1;
  const review: ReviewRow = {
    event_id: `5eed0000-0000-4000-8000-${String(count).padStart(12, "0")}`,
    title: "Ателие за маски",
    category: "workshop",
    description: "Правим маски.",
    venue: "Работилница Пример",
    address: "ул. Примерна 1",
    area: null,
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
    decision: null,
    refusal_reason: null,
    is_over: false,
    is_published: false,
    ...changes,
  };
  app.database.reviews.push(review);
  return review;
}
const signInAs = (email = EMAIL) =>
  signIn(browser, app.database.accounts, email);

describe("my events", () => {
  test("States: each event has its own, with the reason or a link", async () => {
    const waiting = sent({ title: "Чака" });
    const published = sent({
      title: "Публикувано",
      decision: "approved",
      is_published: true,
    });
    sent({
      title: "Отказано",
      decision: "refused",
      refusal_reason: "За възрастни.\nНе е за деца.",
    });
    sent({ title: "Отказано без причина", decision: "refused" });
    sent({ title: "Свалено", decision: "approved" });
    sent({ title: "Минало", decision: "approved", is_over: true }, -3);
    sent({ title: "Чуждо", contact_email: "bob@example.test" });
    await signInAs();

    const { status, page } = await browser.open("/my-events");

    expect(status).toBe(200);
    expect(page.querySelector("h1")!.text).toBe(accountTexts.myEventsTitle);
    expect(page.querySelector("main")!.text).toContain(EMAIL);
    const shown = page.querySelectorAll("article").map((article) => ({
      title: article.querySelector("h2")!.text,
      text: article.text,
      links: article.querySelectorAll("a").map((a) => a.getAttribute("href")),
    }));
    expect(shown).toEqual([
      ["Чака", eventStates.waiting],
      ["Публикувано", eventStates.published],
      ["Отказано", eventStates.refused],
      ["Отказано без причина", eventStates.refused],
      ["Свалено", eventStates.hidden],
      ["Минало", eventStates.over],
    ].map(([title, state]) => ({
      title,
      text: expect.stringContaining(state),
      links:
        title === "Публикувано"
          ? [
              `/events/${published.event_id}`,
              `/my-events/${published.event_id}`,
            ]
          : title === "Чака"
            ? [`/my-events/${waiting.event_id}`]
            : [],
    })));
    expect(shown[2].text).toContain(
      formatRefusalReason("За възрастни.\nНе е за деца."),
    );
    expect(shown[3].text).toContain(formatRefusalReason(null));
    expect(shown[0].text).not.toContain("ричина");
  });

  test("Kinds of event: each has a drawing of its kind", async () => {
    sent();
    sent({ category: "concert" });
    await signInAs();

    const { page } = await browser.open("/my-events");

    const drawings = page
      .querySelectorAll("article img")
      .map((img) => img.getAttribute("src"));
    expect(drawings).toEqual([
      expect.stringContaining("/workshop-"),
      expect.stringContaining("/concert-"),
    ]);
  });

  test("is_admin fails: the page without the admin's link, and a log entry", async () => {
    await signInAs();
    app.database.failFunction("is_admin");
    const response = await fetch(new URL("/my-events", app.siteUrl), {
      headers: {
        Cookie: [...browser.cookies].map((pair) => pair.join("=")).join("; "),
        "cf-ray": "test-ray-1",
      },
    });
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain('href="/admin"');
    const logged = () =>
      /\{"event":"admin_not_checked".*\}/.exec(app.logged.join("\n"))?.[0] ??
      "{}";
    // No address and no token: see also `afterEach`.
    await expect.poll(() => JSON.parse(logged())).toEqual({
      event: "admin_not_checked",
      requestId: "test-ray-1",
      code: "XX000",
    });
  });

  test("page code in a title or reason stays text", async () => {
    sent({
      title: "<b>Т</b>",
      decision: "refused",
      refusal_reason: "<script>x()</script>",
    });
    await signInAs();
    const { page } = await browser.open("/my-events");
    expect(page.querySelector("article b, article script")).toBeNull();
    expect(page.querySelector("article")!.innerHTML).toContain("&lt;script&gt;");
  });

  test("Visitor: is led to signing in, and nothing is asked", async () => {
    const { status, location, headers } = await browser.open("/my-events");
    expect([status, location]).toEqual([302, "/sign-in"]);
    expect(headers.get("cache-control")).toBe("no-store");
    expect(app.database.calls).toEqual([]);
  });

  test("a session that ended elsewhere leads to signing in", async () => {
    await signInAs();
    app.database.accounts.endAll();
    expect((await browser.open("/my-events")).location).toBe("/sign-in");
    expect(browser.cookies.has(COOKIE)).toBe(false);
    // No circle between the two pages.
    expect((await browser.open("/sign-in")).status).toBe(200);
  });

  test("the database can't be reached: an error, and still signed in", async () => {
    await signInAs();
    const { status, headers } = await app.database.whileUnreachable(() =>
      browser.open("/my-events"),
    );
    expect(status).toBe(503);
    expect(headers.get("cache-control")).toBe("no-store");
    expect(browser.cookies.has(COOKIE)).toBe(true);
    expect(app.logged.join()).toContain("my_events_not_loaded");
  });

  test("a session that can't be renewed now isn't taken as signed out", async () => {
    app.database.accounts.setLifetime(10);
    await signInAs();
    const { status } = await app.database.whileUnreachable(() =>
      browser.open("/my-events"),
    );
    expect(status).toBe(503);
    expect(browser.cookies.has(COOKIE)).toBe(true);
  });

  test("Signing out: the button is there, and then no events", async () => {
    sent();
    await signInAs();
    const { page } = await browser.open("/my-events");
    const form = page.querySelector('form[action="/sign-out"]')!;
    expect(form.getAttribute("method")).toBe("post");
    await browser.send("/sign-out", {});
    expect((await browser.open("/my-events")).location).toBe("/sign-in");
  });
});
