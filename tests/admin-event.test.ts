import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";

import { sofiaDay } from "../app/domain/event-details";
import {
  adminNotices,
  adminStates,
  adminTexts,
  BLOCK_REASON,
} from "../app/texts/admin-bg";
import { formatDay } from "../app/texts/bg";
import { startApp } from "./app-server";
import { type Browser, signIn, startBrowser } from "./organiser-browser";
import type { AdminEventRow } from "./stand-in-admin";

let app: Awaited<ReturnType<typeof startApp>>;
let browser: Browser;
const ADMIN = "admin@example.test";
const SENDER = "ana@example.test";
const ID = "5eed0000-0000-4000-8000-000000000001";
const PAGE = `/admin/events/${ID}`;
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

beforeAll(async () => {
  app = await startApp({ hasAccounts: true });
}, 60_000);
beforeEach(async () => {
  app.reset();
  browser = startBrowser(app.siteUrl);
  await signIn(browser, app.database.accounts, ADMIN);
});
afterAll(() => app?.stop());

function add(changes: Partial<AdminEventRow> = {}): AdminEventRow {
  const performance = { starts_at: inDays(5), ends_at: null };
  const event: AdminEventRow = {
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
    state: "published",
    is_published: true,
    can_show: false,
    source: null,
    contact_email: SENDER,
    is_sender_blocked: false,
    ...changes,
  };
  app.database.admin.events.push(event);
  return event;
}
const collected = (changes: Partial<AdminEventRow> = {}) =>
  add({
    source: "sofia-puppet-theatre",
    contact_email: null,
    checked_at: inDays(-1),
    ...changes,
  });
type Page = Awaited<ReturnType<Browser["open"]>>["page"];
const buttons = (page: Page) =>
  page.querySelectorAll("main button").map((button) => button.text);
const notice = (page: Page) => page.querySelector("#notice")?.text;

describe("the page", () => {
  test("a public sent event: details, state, sender and both steps", async () => {
    add();
    const { status, page, headers } = await browser.open(PAGE);
    expect(status).toBe(200);
    expect(headers.get("cache-control")).toBe("no-store");
    const text = page.querySelector("main")!.text;
    for (const part of [
      "Ателие за маски",
      "Работилница Пример",
      adminStates.published,
      SENDER,
      formatDay(sofiaDay(inDays(5)), new Date().toISOString()),
    ]) {
      expect(text).toContain(part);
    }
    // The browser's history keeps titles.
    expect(page.querySelector("title")!.text).not.toContain("маски");
    expect(page.querySelector(`a[href="/events/${ID}"]`)).not.toBeNull();
    expect(buttons(page)).toEqual([adminTexts.hide, adminTexts.block]);
  });

  test("an event on five days has all of them in view", async () => {
    add({
      performances: [5, 6, 7, 8, 9].map((days) => ({
        starts_at: inDays(days),
        ends_at: null,
      })),
    });
    const { page } = await browser.open(PAGE);

    expect(page.querySelectorAll("article h3")).toHaveLength(5);
    expect(page.querySelector("article details")).toBeNull();
  });

  test("the drawing is the one of the public page", async () => {
    // Events with IDs in a row have different drawings.
    for (const event_id of [ID, ID.replace(/1$/, "2")]) {
      app.database.answerWithEvents([add({ event_id })]);
      const own = await browser.open(`/admin/events/${event_id}`);
      const open = await browser.open(`/events/${event_id}`);
      const drawing = own.page.querySelector("main img")?.getAttribute("src");
      expect(drawing).toContain("workshop");
      expect(open.page.querySelector("main img")!.getAttribute("src")).toBe(
        drawing,
      );
    }
  });

  test("Sender no longer known: a collected event offers no blocking", async () => {
    collected();
    const { page } = await browser.open(PAGE);
    expect(page.text).toContain("Столичен куклен театър");
    expect(buttons(page)).toEqual([adminTexts.hide]);
  });

  test("what each state offers", async () => {
    for (const [changes, offered] of [
      [{ state: "hidden", is_published: false, can_show: true }, [adminTexts.show, adminTexts.block]],
      [{ state: "waiting", is_published: false }, [adminTexts.block]],
      [{ state: "refused", is_published: false }, [adminTexts.block]],
      // Its page is still there.
      [{ state: "over", is_published: true }, [adminTexts.hide, adminTexts.block]],
      [{ state: "over", is_published: false }, [adminTexts.block]],
      [{ state: "over", is_published: false, can_show: true }, [adminTexts.show, adminTexts.block]],
      [{ state: "sourceOff", source: "x", contact_email: null }, [adminTexts.hide]],
      [{ is_sender_blocked: true }, [adminTexts.hide]],
    ] as [Partial<AdminEventRow>, string[]][]) {
      app.database.admin.reset();
      add(changes);
      const { page } = await browser.open(PAGE);
      expect(buttons(page), JSON.stringify(changes)).toEqual(offered);
      const isPublic = changes.is_published !== false && !changes.source;
      expect(page.querySelector(`a[href="/events/${ID}"]`) !== null).toBe(
        isPublic,
      );
      if (changes.is_sender_blocked) {
        expect(page.text).toContain(adminTexts.isBlocked);
      }
    }
  });

  test("an unknown event, or another organiser: not found", async () => {
    expect((await browser.open(PAGE)).status).toBe(404);
    app.database.calls.length = 0;
    expect((await browser.open("/admin/events/x")).status).toBe(404);
    add();
    browser = startBrowser(app.siteUrl);
    await signIn(browser, app.database.accounts, SENDER);
    expect((await browser.open(PAGE)).status).toBe(404);
    expect((await browser.send(PAGE, { intent: "hide" })).status).toBe(404);
    expect(app.database.admin.events[0].is_published).toBe(true);
  });
});

describe("hiding and showing again", () => {
  test("Hiding, Showing again, Sent twice", async () => {
    const event = collected();
    for (const [intent, isPublic] of [
      ["hide", false],
      ["hide", false],
      ["show", true],
      ["show", true],
    ] as const) {
      const { status, page } = await browser.send(PAGE, { intent });
      expect(status).toBe(200);
      expect(event.is_published).toBe(isPublic);
      expect(notice(page)).toBe(adminNotices[isPublic ? "shown" : "hidden"]);
      expect(buttons(page)).toEqual([
        isPublic ? adminTexts.hide : adminTexts.show,
      ]);
    }
  });

  test("Source is off: the page says when the event will be public", async () => {
    collected({ source: "sofia-opera", state: "hidden", is_published: false });
    const { status, page } = await browser.send(PAGE, { intent: "show" });
    expect(status).toBe(200);
    expect(notice(page)).toBe(adminNotices.shownSourceOff);
    expect(buttons(page)).toEqual([adminTexts.hide]);
  });

  test("Waiting or refused: stays unpublished, and the page says why", async () => {
    for (const [state, told] of [
      ["waiting", adminNotices.stillWaiting],
      ["refused", adminNotices.stillRefused],
    ]) {
      app.database.admin.reset();
      const event = add({ state, is_published: false });
      const { status, page } = await browser.send(PAGE, { intent: "show" });
      expect(status).toBe(422);
      expect(notice(page)).toBe(told);
      expect(event.is_published).toBe(false);
    }
  });
});

describe("blocking", () => {
  test("Blocking: with the reason for the sender", async () => {
    const event = add();
    const { status, page } = await browser.send(PAGE, { intent: "block" });
    expect(status).toBe(200);
    expect(notice(page)).toBe(adminNotices.blocked);
    expect(event.is_published).toBe(true);
    expect(page.text).toContain(adminTexts.isBlocked);
    expect(
      app.database.calls.find(({ path }) => path.endsWith("admin_block_sender"))!
        .body,
    ).toEqual({ wanted_id: ID, hide_events: false, reason: BLOCK_REASON });
    expect(BLOCK_REASON.length).toBeLessThanOrEqual(500);
  });

  test("Hiding too", async () => {
    const event = add();
    const { page } = await browser.send(PAGE, {
      intent: "block",
      "hide-events": "yes",
    });
    expect(notice(page)).toBe(adminNotices.blockedAndHidden);
    expect(event.is_published).toBe(false);
  });

  test("Own address, and a sender who is gone meanwhile", async () => {
    const event = add({ contact_email: ADMIN });
    const own = await browser.send(PAGE, { intent: "block" });
    expect([own.status, notice(own.page)]).toEqual([
      422,
      adminNotices.ownAddress,
    ]);
    event.contact_email = null;
    const gone = await browser.send(PAGE, { intent: "block" });
    expect([gone.status, notice(gone.page)]).toEqual([
      422,
      adminNotices.noSender,
    ]);
  });
});

test("Database can't be reached: the step isn't confirmed", async () => {
  add();
  const { status, page } = await app.database.whileUnreachable(() =>
    browser.send(PAGE, { intent: "hide" }),
  );
  expect(status).toBe(503);
  expect(notice(page)).toBe(adminNotices.notConfirmed);
  expect(page.querySelector(`a[href="${PAGE}"]`)).not.toBeNull();
  expect(app.logged.join("\n")).toContain("admin_step_failed");
  expect(app.logged.join("\n")).not.toMatch(/example\.test|eyJ/);
});

test("a step that makes no sense, or of another site: nothing changes", async () => {
  const event = add();
  expect((await browser.send(PAGE, { intent: "delete" })).status).toBe(400);
  const foreign = await browser.send(
    PAGE,
    { intent: "hide" },
    { Origin: "https://evil.example.test" },
  );
  expect(foreign.status).toBeGreaterThanOrEqual(400);
  expect(event.is_published).toBe(true);
});
