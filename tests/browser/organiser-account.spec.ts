import type { Page } from "@playwright/test";

import { type App, expect, test } from "./app-test";

test.use({ hasAccounts: true });

const EMAIL = "ana@example.test";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const codeField = (page: Page) => page.getByLabel("Код от имейла");

/** Until React has taken over; only then a button leaves the page open. */
const open = (page: Page, path: string) =>
  page.goto(path, { waitUntil: "networkidle" });

async function askForCode(page: Page) {
  await page.getByRole("textbox", { name: "Имейл" }).fill(EMAIL);
  await button(page, "Изпратете ми код").click();
  await expect(heading(page, "Напишете кода")).toBeVisible();
}

async function signIn(page: Page, app: App) {
  await open(page, "/sign-in");
  await askForCode(page);
  await codeField(page).fill(app.database.accounts.codeFor(EMAIL)!);
  await button(page, "Вход").click();
  await expect(heading(page, "Моите събития")).toBeVisible();
}

function addEvents(app: App) {
  const performances = [
    {
      starts_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      ends_at: null,
    },
  ];
  const base = {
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
    performances,
    last_performance: performances[0],
    checked_at: null,
    contact_email: EMAIL,
    decision: null,
    refusal_reason: null,
    is_over: false,
    is_published: false,
  };
  app.database.reviews.push(
    {
      ...base,
      event_id: "5eed0000-0000-4000-8000-000000000001",
      title: "Ателие за маски",
    },
    {
      ...base,
      event_id: "5eed0000-0000-4000-8000-000000000002",
      title: "Многодългозаглавиебезинтервали".repeat(4),
      decision: "refused",
      refusal_reason: "За възрастни.",
    },
    {
      ...base,
      event_id: "5eed0000-0000-4000-8000-000000000003",
      title: "Куклен театър",
      decision: "approved",
      is_published: true,
    },
  );
}

test.describe("with scripts", () => {
  test("signing in: the focus follows each step", async ({ page, app }) => {
    await page.goto("/");
    await page
      .getByRole("link", { name: "За организатори: моите събития" })
      .click();
    await expect(heading(page, "Вход за организатори")).toBeVisible();
    await open(page, "/sign-in");

    await button(page, "Изпратете ми код").click();
    const email = page.getByRole("textbox", { name: "Имейл" });
    await expect(email).toBeFocused();
    await expect(email).toHaveAccessibleDescription("Напишете имейла си.");

    await askForCode(page);
    await expect(heading(page, "Напишете кода")).toBeFocused();
    await expect(page).toHaveTitle(/^Напишете кода/);

    await codeField(page).fill("1");
    await button(page, "Вход").click();
    await expect(
      page.getByRole("region", { name: /Този код не е верен/ }),
    ).toBeFocused();

    await codeField(page).fill(app.database.accounts.codeFor(EMAIL)!);
    await codeField(page).press("Enter");
    await expect(heading(page, "Моите събития")).toBeFocused();
    await expect(page).toHaveURL(/\/my-events$/);
  });

  test("scripts can't read the session", async ({ page, app }) => {
    await signIn(page, app);
    expect(await page.evaluate("document.cookie")).toBe("");
    expect(
      await page.evaluate(
        "JSON.stringify(localStorage) + JSON.stringify(sessionStorage)",
      ),
    ).not.toMatch(/example\.test|eyJ/);
  });

  test("Signing out: going back shows no events", async ({ page, app }) => {
    addEvents(app);
    await signIn(page, app);
    await expect(page.getByRole("article")).toHaveCount(3);
    await button(page, "Изход").click();
    await expect(heading(page, "Детски събития в София")).toBeVisible();
    await page.goBack();
    await expect(heading(page, "Вход за организатори")).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(0);
  });

  test("Deleting asks once more, and then the account is gone", async ({
    page,
    app,
  }) => {
    addEvents(app);
    await signIn(page, app);
    await page.getByRole("link", { name: "Изтрийте профила" }).click();
    await expect(heading(page, "Изтриване на профила")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await button(page, "Изтрийте профила").click();
    await expect(heading(page, "Профилът е изтрит")).toBeFocused();
    await page.goto("/my-events");
    await expect(heading(page, "Вход за организатори")).toBeVisible();
  });
});
