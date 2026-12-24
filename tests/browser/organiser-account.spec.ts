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
  await page.getByLabel("Имейл (задължително)").fill(EMAIL);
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

for (const [part, role, width] of [
  ["at the foot of the page on a phone", "contentinfo", 390],
  ["at the top on a wide screen", "banner", 1280],
] as const) {
  test(`the link for organisers is there once, ${part}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");

    const name = "За организатори: моите събития";
    await expect(page.getByRole("link", { name })).toHaveCount(1);
    const link = page.getByRole(role).getByRole("link", { name });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", "/my-events");
  });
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
    const email = page.getByLabel("Имейл (задължително)");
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

  test("a lost connection keeps the address and the code", async ({ page }) => {
    await open(page, "/sign-in");
    await askForCode(page);
    await codeField(page).fill("12345678");
    await page.route("**/sign-in.data*", (route) => route.abort());
    await button(page, "Вход").click();
    await expect(
      page.getByRole("region", { name: /Не получихме отговор/ }),
    ).toBeFocused();
    await expect(codeField(page)).toHaveValue("12345678");
    await expect(page.locator("input[name=email]").first()).toHaveValue(EMAIL);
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

  test("a mistake in the form keeps the account's address", async ({
    page,
    app,
  }) => {
    await signIn(page, app);
    await open(page, "/submit-event");
    await button(page, "Вижте как ще изглежда").click();
    await expect(page.locator("#mistakes")).toBeFocused();
    await expect(page.locator("#mistakes")).not.toContainText("имейл");
    await expect(page.locator("form strong", { hasText: EMAIL })).toBeVisible();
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

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("every step works", async ({ page, app }) => {
    addEvents(app);
    await page.goto("/sign-in");
    await button(page, "Изпратете ми код").click();
    await expect(page.getByLabel("Имейл (задължително)")).toBeFocused();
    await askForCode(page);
    await codeField(page).fill("1");
    await button(page, "Вход").click();
    await expect(page.locator("#notice")).toBeFocused();
    await codeField(page).fill(app.database.accounts.codeFor(EMAIL)!);
    await button(page, "Вход").click();
    await expect(page.getByRole("article")).toHaveCount(3);

    await page.getByRole("link", { name: "Изтрийте профила" }).click();
    await button(page, "Изтрийте профила").click();
    await expect(heading(page, "Профилът е изтрит")).toBeVisible();
  });
});

for (const width of [320, 390]) {
  test(`nothing is cut off or too small at ${width} pixels`, async ({
    page,
    app,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    addEvents(app);
    const check = async () => {
      expect(
        await page.evaluate(
          "document.documentElement.scrollWidth - document.documentElement.clientWidth",
        ),
      ).toBe(0);
      const small = await page.evaluate(
        `[...document.querySelectorAll("main :is(a, button, input:not([type=hidden]))")]
          .filter((control) => control.getBoundingClientRect().height < 40)
          .map((control) => control.textContent)`,
      );
      expect(small).toEqual([]);
    };
    await open(page, "/sign-in");
    await check();
    await askForCode(page);
    await check();
    await codeField(page).fill(app.database.accounts.codeFor(EMAIL)!);
    await button(page, "Вход").click();
    await expect(page.getByRole("article")).toHaveCount(3);
    await check();
    await open(page, "/delete-account");
    await check();
    await open(page, "/submit-event");
    await expect(page.getByText(EMAIL)).toBeVisible();
    expect(
      await page.evaluate(
        "document.documentElement.scrollWidth - document.documentElement.clientWidth",
      ),
    ).toBe(0);
  });
}
