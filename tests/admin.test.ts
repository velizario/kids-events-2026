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
import { reportTexts } from "../app/texts/report-bg";
import { adminNotices, adminStates, adminTexts } from "../app/texts/admin-bg";
import { formatDay } from "../app/texts/bg";
import { reviewLink } from "../app/lib/review-link.server";
import { startApp } from "./app-server";
import { type Browser, signIn, startBrowser } from "./organiser-browser";
import type { AdminEventRow } from "./stand-in-admin";
import { SITE_KEY, startStandInEmailService } from "./stand-in-email-service";

let service: Awaited<ReturnType<typeof startStandInEmailService>>;
let app: Awaited<ReturnType<typeof startApp>>;
let browser: Browser;
const ADMIN = "admin@example.test";
const ID = "5eed0000-0000-4000-8000-000000000001";
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

beforeAll(async () => {
  service = await startStandInEmailService();
  app = await startApp({ hasAccounts: true, emailSettings: service.settings });
}, 60_000);
beforeEach(() => {
  app.reset();
  browser = startBrowser(app.siteUrl);
});
afterEach(() => {
  expect(app.logged.join("\n")).not.toMatch(/example\.test|eyJ|Търсено/);
});
afterAll(async () => {
  await app?.stop();
  await service?.stop();
});

const signInAs = (email = ADMIN) =>
  signIn(browser, app.database.accounts, email);

function addEvent(changes: Partial<AdminEventRow> = {}) {
  const performance = { starts_at: inDays(5), ends_at: null };
  const event: AdminEventRow = {
    event_id: ID,
    title: "Търсено ателие",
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
    contact_email: "ana@example.test",
    is_sender_blocked: false,
    ...changes,
  };
  app.database.admin.events.push(event);
  return event;
}
/** The calls for the database that only the admin may make. */
const steps = () =>
  app.database.calls.filter(({ path }) => path.includes("/rpc/admin_"));

describe("who may open it", () => {
  test("Admin: my events leads there, and it isn't stored", async () => {
    await signInAs();
    const { page } = await browser.open("/my-events");
    expect(page.querySelector('a[href="/admin"]')!.text).toBe(
      adminTexts.title,
    );
    const { status, headers, page: overview } = await browser.open("/admin");
    expect(status).toBe(200);
    expect(headers.get("cache-control")).toBe("no-store");
    expect(overview.querySelector("h1")!.text).toBe(adminTexts.title);
  });

  test("Another organiser: there is no such page", async () => {
    await signInAs("ana@example.test");
    const mine = await browser.open("/my-events");
    expect(mine.page.querySelector('a[href="/admin"]')).toBeNull();
    app.database.admin.blocked.push({
      email: "x@example.test",
      blocked_at: inDays(-1),
    });
    expect((await browser.open("/admin")).status).toBe(404);
    const sent = await browser.send("/admin", {
      intent: "unblock",
      email: "x@example.test",
    });
    expect(sent.status).toBe(404);
    expect(app.database.admin.blocked).toHaveLength(1);
    expect((await browser.open("/my-events")).status).toBe(200);
  });

  test("Visitor with a link: signs in and comes back", async () => {
    addEvent();
    for (const path of ["/admin", `/admin/events/${ID}`]) {
      browser = startBrowser(app.siteUrl);
      const { status, location } = await browser.open(path);
      expect(status).toBe(302);
      expect(location).toBe(`/sign-in?next=${encodeURIComponent(path)}`);
      await browser.send(location!, { intent: "send-code", email: ADMIN });
      const signedIn = await browser.send(location!, {
        intent: "sign-in",
        email: ADMIN,
        code: app.database.accounts.codeFor(ADMIN)!,
      });
      expect([signedIn.status, signedIn.location]).toEqual([303, path]);
      // Also for someone who is signed in already.
      expect((await browser.open(location!)).location).toBe(path);
    }
  });

  test("signing in leads nowhere else", async () => {
    await signInAs();
    for (const next of [
      "https://evil.example.test",
      "//evil.example.test/admin",
      "/admin/../privacy",
      "/admin/events/x",
      "/sign-in",
      "/admin\n",
    ]) {
      const { location } = await browser.open(
        `/sign-in?next=${encodeURIComponent(next)}`,
      );
      expect(location, next).toBe("/my-events");
    }
  });

  test("a session that ended elsewhere leads to signing in", async () => {
    await signInAs();
    app.database.accounts.endAll();
    expect((await browser.open("/admin")).location).toBe(
      "/sign-in?next=%2Fadmin",
    );
    expect(browser.cookies.size).toBe(0);
  });

  test("Another site: nothing changes", async () => {
    app.database.admin.sources.push({
      name: "sofia-opera",
      is_enabled: true,
      has_permission: true,
      last_success_at: null,
    });
    await signInAs();
    const { status } = await browser.send(
      "/admin",
      { intent: "switch-source", source: "sofia-opera", to: "off" },
      { Origin: "https://evil.example.test" },
    );
    expect(status).toBeGreaterThanOrEqual(400);
    expect(steps()).toEqual([]);
  });
});

describe("the overview", () => {
  test("Nothing to do", async () => {
    await signInAs();
    const { page } = await browser.open("/admin");
    expect(page.text).toContain(adminTexts.nothingWaits);
    expect(page.text).toContain(adminTexts.nobodyBlocked);
    expect(page.querySelectorAll("article")).toEqual([]);
  });

  test("Waiting event: leads to the page where the admin decides", async () => {
    const event = addEvent();
    app.database.reviews.push({
      ...event,
      contact_email: "ana@example.test",
      decision: null,
      refusal_reason: null,
      is_over: false,
      is_published: false,
    });
    await signInAs();
    const { page } = await browser.open("/admin");
    const link = page.querySelector("#waiting a")!;
    expect(link.text).toBe(event.title);
    const path = new URL(link.getAttribute("href")!, app.siteUrl);
    const decision = await browser.open(path.pathname + path.search);
    expect(decision.status).toBe(200);
    expect(decision.page.text).toContain(event.title);
  });

  test("a change that waits is marked as one", async () => {
    const event = addEvent();
    const sent = {
      ...event,
      contact_email: "ana@example.test",
      decision: null,
      refusal_reason: null,
      is_over: false,
      is_published: false,
    };
    app.database.reviews.push(sent, {
      ...sent,
      event_id: "5eed0000-0000-4000-8000-0000000000aa",
      changes: { ...event, is_published: true },
    });
    await signInAs();
    const { page } = await browser.open("/admin");
    expect(
      page
        .querySelectorAll("#waiting li")
        .map(({ text }) => text.includes(adminTexts.isChange)),
    ).toEqual([false, true]);
  });

  test("sources: state, last collection, and one button each", async () => {
    app.database.admin.sources.push(
      {
        name: "sofia-puppet-theatre",
        is_enabled: true,
        has_permission: true,
        last_success_at: "2026-12-20T03:00:00+00:00",
      },
      {
        name: "sofia-opera",
        is_enabled: false,
        has_permission: false,
        last_success_at: null,
      },
    );
    await signInAs();
    const { page } = await browser.open("/admin");
    const [theatre, opera] = page.querySelectorAll("#sources li");
    expect(theatre.text).toContain("Столичен куклен театър");
    expect(theatre.text).toContain(
      formatDay("2026-12-20", new Date().toISOString()).replace(/^./, (c) =>
        c.toLowerCase(),
      ),
    );
    expect(theatre.querySelector("button")!.text).toContain(
      adminTexts.switchOff,
    );
    expect(opera.text).toContain(adminTexts.neverCollected);
    expect(opera.text).toContain(adminTexts.noPermission);
    expect(opera.querySelector("button")).toBeNull();
  });

  test("Switching off, and on again", async () => {
    const source = {
      name: "sofia-puppet-theatre",
      is_enabled: true,
      has_permission: true,
      last_success_at: null,
    };
    app.database.admin.sources.push(source);
    await signInAs();
    for (const to of ["off", "on"] as const) {
      const { status, page } = await browser.send("/admin", {
        intent: "switch-source",
        source: source.name,
        to,
      });
      expect(status).toBe(200);
      expect(source.is_enabled).toBe(to === "on");
      expect(page.querySelector("#notice")!.text).toBe(
        adminNotices[to === "on" ? "sourceOn" : "sourceOff"],
      );
    }
  });

  test("No permission, or a step that makes no sense", async () => {
    app.database.admin.sources.push({
      name: "sofia-opera",
      is_enabled: false,
      has_permission: false,
      last_success_at: null,
    });
    await signInAs();
    const { status, page } = await browser.send("/admin", {
      intent: "switch-source",
      source: "sofia-opera",
      to: "on",
    });
    expect(status).toBe(422);
    expect(page.querySelector("#notice")!.text).toBe(adminNotices.noPermission);

    app.database.calls.length = 0;
    const senseless: Record<string, string>[] = [
      { intent: "switch-source", source: "sofia-opera", to: "maybe" },
      { intent: "unknown" },
      {},
    ];
    for (const fields of senseless) {
      expect((await browser.send("/admin", fields)).status).toBe(400);
    }
    expect(steps()).toEqual([]);
  });

  test("Ending a block", async () => {
    app.database.admin.blocked.push(
      { email: "junk@example.test", blocked_at: inDays(-3) },
      { email: "<b>@example.test", blocked_at: inDays(-4) },
    );
    await signInAs();
    const { page } = await browser.open("/admin");
    const [first, second] = page.querySelectorAll("#blocked li");
    expect(first.text).toContain("junk@example.test");
    expect(second.querySelector("b")).toBeNull();
    expect(first.querySelector("input[name=email]")!.getAttribute("value"))
      .toBe("junk@example.test");

    const after = await browser.send("/admin", {
      intent: "unblock",
      email: "junk@example.test",
    });
    expect(after.page.querySelector("#notice")!.text).toBe(
      adminNotices.unblocked,
    );
    expect(app.database.admin.blocked).toHaveLength(1);
  });

  test("Admin closes a report", async () => {
    await signInAs();
    const empty = await browser.open("/admin");
    expect(empty.page.querySelector("#reports")!.text).toContain(
      adminTexts.noReports,
    );

    const report = {
      id: "5eed0000-0000-4000-8000-0000000000a1",
      event_id: ID,
      title: "Търсено ателие",
      kind: "time",
      message: "Започва в <b>11</b>",
      reported_at: inDays(-1),
    };
    app.database.admin.reports.push(report, {
      ...report,
      id: "5eed0000-0000-4000-8000-0000000000a2",
      kind: "cancelled",
      message: null,
    });
    const { page } = await browser.open("/admin");
    const [first, second] = page.querySelectorAll("#reports li");
    expect(first.text).toContain("Търсено ателие");
    expect(first.text).toContain(reportTexts.kinds.time);
    expect(first.text).toContain("Започва в <b>11</b>");
    expect(first.querySelector("b")).toBeNull();
    expect(first.querySelector(`a[href="/admin/events/${ID}"]`)).not.toBeNull();
    expect(second.text).toContain(reportTexts.kinds.cancelled);

    const after = await browser.send("/admin", {
      intent: "close-report",
      report: first.querySelector('input[name="report"]')!.getAttribute("value")!,
    });
    expect(after.page.querySelector("#notice")!.text).toBe(
      adminNotices.reportClosed,
    );
    expect(after.page.querySelectorAll("#reports li")).toHaveLength(1);
    expect(app.database.admin.reports).toHaveLength(1);

    const broken = await browser.send("/admin", {
      intent: "close-report",
      report: "x",
    });
    expect(broken.status).toBe(400);
  });

  test("numbers of the last 7 and 30 days, and clicks for each 100 visits", async () => {
    await signInAs();
    app.database.admin.counts = {
      week: { visit: 0, view: 0, click: 0 },
      month: { visit: 1200, view: 3400, click: 90 },
    };
    const { page } = await browser.open("/admin");
    const rows = page
      .querySelectorAll("#numbers tr")
      .map((row) => row.querySelectorAll("th, td").map(({ text }) => text));
    expect(rows).toEqual([
      ["", adminTexts.lastWeek, adminTexts.lastMonth],
      [adminTexts.visits, "0", "1200"],
      [adminTexts.views, "0", "3400"],
      [adminTexts.clicks, "0", "90"],
      [adminTexts.clicksPerVisits, "–", "7,5"],
    ]);
  });

  test("Database can't be reached: a step isn't confirmed", async () => {
    await signInAs();
    const { status, page } = await app.database.whileUnreachable(() =>
      browser.send("/admin", { intent: "unblock", email: "a@example.test" }),
    );
    expect(status).toBe(503);
    expect(page.querySelector("#notice")!.text).toBe(
      adminNotices.notConfirmed,
    );
    expect(page.querySelector('a[href="/admin"]')).not.toBeNull();
    expect(app.logged.join()).toContain("admin_step_failed");
  });

  test("Database can't be reached: the page can't be opened", async () => {
    await signInAs();
    const opened = await app.database.whileUnreachable(() =>
      browser.open("/admin"),
    );
    expect(opened.status).toBe(503);
    expect(app.logged.join()).toContain("admin_page_not_loaded");
  });
});

describe("finding", () => {
  const search = (q: string) =>
    browser.open(`/admin?q=${encodeURIComponent(q)}`);

  test("Part of a title: each with its state, day and page", async () => {
    const states = Object.keys(adminStates) as (keyof typeof adminStates)[];
    for (const [index, state] of states.entries()) {
      addEvent({ event_id: ID.replace(/.$/, String(index)), state });
    }
    await signInAs();
    const { status, page } = await search(" Търсено ");
    expect(status).toBe(200);
    expect(page.querySelector("input[name=q]")!.getAttribute("value")).toBe(
      "Търсено",
    );
    const found = page.querySelectorAll("#found li");
    expect(found).toHaveLength(states.length);
    for (const [index, item] of found.entries()) {
      expect(item.text).toContain(adminStates[states[index]]);
      expect(item.text).toContain(
        formatDay(sofiaDay(inDays(5)), new Date().toISOString()),
      );
      expect(item.querySelector("a")!.getAttribute("href")).toBe(
        `/admin/events/${ID.replace(/.$/, String(index))}`,
      );
    }
    expect(page.text).not.toContain(adminTexts.moreFound);
  });

  test("nothing found, and more than fit", async () => {
    await signInAs();
    expect((await search("Няма")).page.text).toContain(adminTexts.nothingFound);
    for (let n = 10; n < 31; n += 1) {
      addEvent({ event_id: ID.replace(/..$/, String(n)) });
    }
    const { page } = await search("Търсено");
    expect(page.querySelectorAll("#found li")).toHaveLength(20);
    expect(page.text).toContain(adminTexts.moreFound);
  });

  test("an empty or very long search is harmless", async () => {
    await signInAs();
    for (const q of ["", "   "]) {
      const { page } = await search(q);
      expect(page.querySelector("#found")).toBeNull();
    }
    expect((await search(`а\u0000${"б".repeat(500)}`)).status).toBe(200);
    const found = app.database.calls.find(({ path }) =>
      path.endsWith("admin_find_events"),
    )!;
    expect(found.body.wanted).toMatch(/^а б{198}$/);
  });
});

test("the decision page leads to the admin's page of the event", async () => {
  const event = addEvent();
  app.database.reviews.push({
    ...event,
    contact_email: "ana@example.test",
    decision: null,
    refusal_reason: null,
    is_over: false,
    is_published: false,
  });
  const link = await reviewLink(
    { siteKey: SITE_KEY, siteUrl: new URL(app.siteUrl).origin },
    ID,
  );
  const { page } = await browser.open(link);
  expect(page.querySelector(`a[href="/admin/events/${ID}"]`)!.text).toBe(
    adminTexts.toAdminEvent,
  );
});
