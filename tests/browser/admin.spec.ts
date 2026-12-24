import type { Page } from "@playwright/test";

import type { AdminEventRow } from "../stand-in-admin";
import { type App, expect, test } from "./app-test";

test.use({ hasAccounts: true });

const ADMIN = "admin@example.test";
const ID = "5eed0000-0000-4000-8000-000000000001";
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const notice = (page: Page) => page.locator("#notice");

function prepare(app: App) {
  const performance = {
    starts_at: new Date(Date.now() + 5 * 86_400_000).toISOString(),
    ends_at: null,
  };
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
    contact_email: "ana@example.test",
    is_sender_blocked: false,
  };
  const { admin } = app.database;
  admin.events.push(event, {
    ...event,
    event_id: ID.replace(/1$/, "2"),
    title: "Маски".padEnd(110, "дългозаглавие"),
    state: "waiting",
    is_published: false,
  });
  admin.sources.push(
    {
      name: "sofia-puppet-theatre",
      is_enabled: true,
      has_permission: true,
      last_success_at: new Date().toISOString(),
    },
    {
      name: "sofia-opera",
      is_enabled: false,
      has_permission: false,
      last_success_at: null,
    },
  );
  admin.reports.push({
    id: ID.replace(/1$/, "a"),
    event_id: ID,
    title: "Ателие за маски",
    kind: "time",
    message: "Започва в 11",
    reported_at: new Date().toISOString(),
  });
  admin.blocked.push({
    email: `${"x".repeat(60)}@example.test`,
    blocked_at: new Date().toISOString(),
  });
}

/** Opens a page of the admin, who has to sign in first. */
async function openAsAdmin(page: Page, app: App, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
  await page.getByLabel("Имейл (задължително)").fill(ADMIN);
  await button(page, "Изпратете ми код").click();
  const code = page.getByLabel("Код от имейла");
  await code.waitFor();
  await code.fill(app.database.accounts.codeFor(ADMIN)!);
  await button(page, "Вход").click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
}

for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? "with scripts" : "without scripts", () => {
    test.use({ javaScriptEnabled });

    test("finding, hiding, showing, blocking and ending the block", async ({
      page,
      app,
    }) => {
      prepare(app);
      await openAsAdmin(page, app, "/admin");
      await page
        .getByLabel("Част от заглавието или адрес на страница")
        .fill("Ателие");
      await page.keyboard.press("Enter");
      await page
        .locator("#find")
        .getByRole("link", { name: "Ателие за маски" })
        .click();
      await page.waitForLoadState("networkidle");

      await button(page, "Скрийте събитието").click();
      await expect(notice(page)).toBeFocused();
      await expect(notice(page)).toBeInViewport();
      await expect(notice(page)).toHaveText("Събитието вече не е публично.");
      await button(page, "Покажете събитието отново").click();
      await expect(notice(page)).toHaveText("Събитието отново е публично.");
      await expect(notice(page)).toBeFocused();

      await page
        .getByLabel("Скрийте и публикуваните събития от този имейл")
        .check();
      await button(page, "Спрете подателя").click();
      await expect(notice(page)).toContainText("публикуваните са скрити");
      await expect(button(page, "Спрете подателя")).toHaveCount(0);

      await page.getByRole("link", { name: "Към управлението" }).click();
      await page.waitForLoadState("networkidle");
      await button(page, /^Приемайте отново.*ana@/).click();
      await expect(notice(page)).toBeFocused();
      await expect(
        button(page, /^Приемайте отново.*ana@/),
      ).toHaveCount(0);
      await button(page, /^Готово, премахнете.*Ателие/).click();
      await expect(notice(page)).toHaveText("Съобщението е премахнато.");
      await expect(notice(page)).toBeFocused();
      await button(page, /^Изключете.*Столичен/).click();
      await expect(notice(page)).toContainText("Източникът е изключен");
      await expect(
        button(page, /^Включете.*Столичен/),
      ).toBeVisible();
    });
  });
}

test("a lost connection keeps the page and says so", async ({ page, app }) => {
  prepare(app);
  await openAsAdmin(page, app, `/admin/events/${ID}`);
  await page.waitForLoadState("networkidle");
  await page.route(`**/admin/events/${ID}.data*`, (route) => route.abort());
  await button(page, "Скрийте събитието").click();
  await expect(notice(page)).toContainText("Не получихме отговор");
  await expect(page).toHaveTitle(/^Опитайте отново/);
  await expect(button(page, "Скрийте събитието")).toBeEnabled();
});

for (const width of [320, 390]) {
  test(`nothing is cut off or too small at ${width} pixels`, async ({
    page,
    app,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    prepare(app);
    const check = async () => {
      expect(
        await page.evaluate(
          "document.documentElement.scrollWidth - document.documentElement.clientWidth",
        ),
      ).toBe(0);
      // An address inside a text is no button, a box is as big as its label, and
      // the way to the event belongs to the event's own page.
      const small = await page.evaluate(
        `[...document.querySelectorAll("main :is(a, button, label:has(input), input:not([type=hidden], [type=checkbox]))")]
          .filter((control) => !/^mailto:|google/.test(control.href))
          .filter((control) => control.getBoundingClientRect().height < 40)
          .map((control) => control.outerHTML)`,
      );
      expect(small).toEqual([]);
    };
    await openAsAdmin(page, app, "/admin");
    await check();
    await page.goto(`/admin?q=${encodeURIComponent("аски")}`);
    await expect(page.locator("#found li")).toHaveCount(2);
    await check();
    for (const end of ["1", "2"]) {
      await page.goto(`/admin/events/${ID.replace(/1$/, end)}`);
      await expect(button(page, "Спрете подателя")).toBeVisible();
      await check();
    }
  });
}
