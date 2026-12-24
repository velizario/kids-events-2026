import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";

import { eventStates } from "../app/texts/accounts-bg";
import { myEventNotices, myEventTexts } from "../app/texts/my-event-bg";
import { startApp } from "./app-server";
import { type Browser, signIn, startBrowser } from "./organiser-browser";
import type { ReviewRow } from "./stand-in-database";

// The page of one's own event: cancelling, taking it back and withdrawing.
let app: Awaited<ReturnType<typeof startApp>>;
let browser: Browser;
const EMAIL = "ana@example.test";
const ID = "5eed0000-0000-4000-8000-000000000001";
const PATH = `/my-events/${ID}`;

beforeAll(async () => {
  app = await startApp({ hasAccounts: true });
}, 60_000);
beforeEach(() => {
  app.reset();
  browser = startBrowser(app.siteUrl);
});
afterAll(() => app?.stop());

function sent(changes: Partial<ReviewRow> = {}): ReviewRow {
  const performance = {
    starts_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    ends_at: null,
  };
  const review: ReviewRow = {
    event_id: ID,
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
    decision: "approved",
    refusal_reason: null,
    is_over: false,
    is_published: true,
    ...changes,
  };
  app.database.reviews.push(review);
  return review;
}
const waiting = { decision: null, is_published: false };
/** A change of an event, by default waiting. */
const change = (event: ReviewRow, changes: Partial<ReviewRow> = {}) =>
  sent({
    ...waiting,
    event_id: "5eed0000-0000-4000-8000-000000000002",
    changes: event,
    ...changes,
  });
const signInAs = (email = EMAIL) =>
  signIn(browser, app.database.accounts, email);
type Page = Awaited<ReturnType<Browser["open"]>>["page"];
const buttons = (page: Page) =>
  page
    .querySelectorAll("main button[name=intent]")
    .map((button) => button.getAttribute("value"));
const open = async () => {
  await signInAs();
  return browser.open(PATH);
};
const send = (intent: string) => browser.send(PATH, { intent });

describe("what the page offers", () => {
  test("published: its page, a change and cancelling", async () => {
    sent();
    const { status, page, headers } = await open();
    expect(status).toBe(200);
    expect(headers.get("cache-control")).toBe("no-store");
    expect(page.querySelector("h1")!.text).toBe("Ателие за маски");
    expect(page.querySelector("title")!.text).not.toContain("Ателие");
    expect(page.text).toContain(eventStates.published);
    expect(page.querySelector(`a[href="/events/${ID}"]`)).not.toBeNull();
    expect(page.querySelector(`a[href="${PATH}/change"]`)).not.toBeNull();
    expect(buttons(page)).toEqual(["cancel"]);
  });

  test("a change waits: withdrawing it, and no second one", async () => {
    change(sent());
    const { page } = await open();
    expect(page.text).toContain(myEventTexts.changeWaits);
    expect(page.querySelector(`a[href="${PATH}/change"]`)).toBeNull();
    expect(buttons(page)).toEqual(["withdraw", "cancel"]);
  });

  test.each([
    ["over", { is_over: true }],
    ["hidden", { is_published: false }],
  ] as [string, Partial<ReviewRow>][])(
    "Event %s while its change waits: it is shown and can be withdrawn",
    async (_name, state) => {
      change(sent(state));
      const { page } = await open();
      expect(page.text).toContain(myEventTexts.changeWaits);
      expect(buttons(page)).toEqual(["withdraw"]);
      const list = (await browser.open("/my-events")).page;
      expect(list.querySelector("article")!.text).toContain(
        myEventTexts.changeWaits,
      );
      expect(list.querySelector(`a[href="${PATH}"]`)).not.toBeNull();
    },
  );

  test("a change was refused: the reason, and a new change", async () => {
    change(sent(), { decision: "refused", refusal_reason: "Неясно" });
    const { page } = await open();
    expect(page.text).toContain("Неясно");
    expect(page.querySelector(`a[href="${PATH}/change"]`)).not.toBeNull();
    expect(buttons(page)).toEqual(["cancel"]);
  });

  test.each([
    ["waiting", waiting, ["withdraw"]],
    ["cancelled", { is_cancelled: true }, ["restore"]],
    ["refused", { decision: "refused", is_published: false }, []],
    ["hidden", { is_published: false }, []],
    ["over", { is_over: true }, []],
  ] as [keyof typeof eventStates, Partial<ReviewRow>, string[]][])(
    "%s",
    async (state, changes, offered) => {
      sent(changes);
      const { page } = await open();
      expect(page.text).toContain(eventStates[state]);
      expect(buttons(page)).toEqual(offered);
      expect(page.querySelector(`a[href="${PATH}/change"]`)).toBeNull();
    },
  );
});

describe("the steps", () => {
  test("Cancelling, and Taking it back, without scripts", async () => {
    const event = sent();
    await signInAs();
    const cancelled = await send("cancel");
    expect(cancelled.status).toBe(200);
    expect(event.is_cancelled).toBe(true);
    expect(cancelled.page.querySelector("#notice")!.text).toBe(
      myEventNotices.cancelled,
    );
    expect(buttons(cancelled.page)).toEqual(["restore"]);

    const restored = await send("restore");
    expect(event.is_cancelled).toBe(false);
    expect(restored.page.querySelector("#notice")!.text).toBe(
      myEventNotices.restored,
    );
  });

  test("Waiting event: withdrawn, back to the list without it", async () => {
    const event = sent(waiting);
    await signInAs();
    const { status, location } = await send("withdraw");
    expect([status, location]).toEqual([303, "/my-events"]);
    expect(event.decision).toBe("withdrawn");
    const { page } = await browser.open("/my-events");
    expect(page.querySelectorAll("article")).toEqual([]);
    expect((await browser.open(PATH)).status).toBe(404);
  });

  test("Withdrawn already, and tried again: back to the list", async () => {
    sent({ ...waiting, decision: "withdrawn" });
    await signInAs();
    expect((await send("withdraw")).location).toBe("/my-events");
  });

  test("a change is withdrawn: the page says so and offers a new one", async () => {
    change(sent());
    await signInAs();
    const { page } = await send("withdraw");
    expect(page.querySelector("#notice")!.text).toBe(myEventNotices.withdrawn);
    expect(page.querySelector(`a[href="${PATH}/change"]`)).not.toBeNull();
  });

  test("Hidden by the admin meanwhile: it says that it wasn't possible", async () => {
    const event = sent({ is_published: false });
    await signInAs();
    const { status, page } = await send("cancel");
    expect(status).toBe(409);
    expect(event.is_cancelled).toBeUndefined();
    expect(page.querySelector("#notice")!.text).toBe(
      myEventNotices.notPossible,
    );
  });

  test("the database fails: the page says that it isn't sure", async () => {
    sent();
    await signInAs();
    app.database.failFunction("manage_my_event");
    const { status, page } = await send("cancel");
    expect(status).toBe(503);
    expect(page.querySelector("#notice")!.text).toBe(
      myEventNotices.notConfirmed,
    );
    expect(app.logged.join()).toContain("my_event_step_failed");
    expect(app.logged.join("\n")).not.toMatch(/example\.test|eyJ/);
  });

  test("anything else is refused", async () => {
    sent();
    await signInAs();
    expect((await send("delete")).status).toBe(400);
  });
});

describe("who", () => {
  test("Someone else: as if there were no such event", async () => {
    const event = sent();
    await signInAs("bob@example.test");
    for (const path of [PATH, "/my-events/x"]) {
      expect((await browser.open(path)).status).toBe(404);
    }
    expect((await send("cancel")).status).toBe(404);
    expect(event.is_cancelled).toBeUndefined();
  });

  test("Visitor: is led to signing in, and nothing is asked", async () => {
    sent();
    expect((await browser.open(PATH)).location).toBe("/sign-in");
    expect((await send("cancel")).location).toBe("/sign-in");
    expect(app.database.calls).toEqual([]);
  });

  test("a request from another site changes nothing", async () => {
    const event = sent();
    await signInAs();
    await browser.send(
      PATH,
      { intent: "cancel" },
      { Origin: "https://other.example" },
    );
    expect(event.is_cancelled).toBeUndefined();
  });
});

test("my events lead to the page, and say what became of a change", async () => {
  change(sent(), { decision: "refused", refusal_reason: "Неясно" });
  await signInAs();
  const { page } = await browser.open("/my-events");
  const articles = page.querySelectorAll("article");
  expect(articles).toHaveLength(1);
  expect(articles[0].text).toContain(eventStates.published);
  expect(articles[0].text).toContain("Неясно");
  expect(articles[0].querySelector(`a[href="${PATH}"]`)).not.toBeNull();
});
