import type { Page } from "@playwright/test";

import { type App, expect, test } from "./app-test";

test.use({ hasAccounts: true });

const EMAIL = "ana@example.test";
const ID = "5eed0000-0000-4000-8000-000000000001";
const TITLE = "Ателие за маски";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
/** Until React has taken over; only then a button leaves the page open. */
const open = (page: Page, path: string) =>
  page.goto(path, { waitUntil: "networkidle" });

function addEvent(app: App, title = TITLE) {
  const performance = {
    starts_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    ends_at: null,
  };
  app.database.reviews.push({
    event_id: ID,
    title,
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
  });
}

async function signIn(page: Page, app: App) {
  await page.goto("/sign-in");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Имейл (задължително)").fill(EMAIL);
  await button(page, "Изпратете ми код").click();
  await expect(heading(page, "Напишете кода")).toBeVisible();
  await page
    .getByLabel("Код от имейла")
    .fill(app.database.accounts.codeFor(EMAIL)!);
  await button(page, "Вход").click();
  await expect(heading(page, "Моите събития")).toBeVisible();
}

async function changeTheVenue(page: Page) {
  await page.getByRole("link", { name: "Променете събитието" }).click();
  await expect(heading(page, "Променете събитието")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByLabel("Заглавие (задължително)")).toHaveValue(TITLE);
  await page.getByLabel("Място (задължително)").fill("Нова зала");
  await button(page, "Вижте как ще изглежда").first().click();
  await expect(page.locator("#preview")).toBeVisible();
  await expect(page.getByText("Нова зала")).toBeVisible();
  await button(page, "Изпратете събитието").click();
  await expect(page.getByText("тя чака одобрение").first()).toBeVisible();
  await expect(heading(page, TITLE)).toBeVisible();
}

test("Cancelling and taking it back: the focus follows", async ({
  page,
  app,
}) => {
  addEvent(app);
  await signIn(page, app);
  await page.getByRole("link", { name: /Промяна или отмяна/ }).click();
  await expect(heading(page, TITLE)).toBeVisible();
  await page.waitForLoadState("networkidle");

  await button(page, "Отменете събитието").click();
  await expect(
    page.getByRole("region", { name: /Събитието е отменено/ }),
  ).toBeFocused();
  await expect(page.getByText("Отменено", { exact: true })).toBeVisible();

  await button(page, "Върнете събитието").click();
  await expect(
    page.getByRole("region", { name: /отново е в списъка/ }),
  ).toBeFocused();
  await expect(button(page, "Отменете събитието")).toBeVisible();
});

test("a lost connection says so and changes nothing", async ({ page, app }) => {
  addEvent(app);
  await signIn(page, app);
  await open(page, `/my-events/${ID}`);
  await page.route(/my-events.*\.data/, (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await button(page, "Отменете събитието").click();
  await expect(
    page.getByRole("region", { name: /Не получихме отговор/ }),
  ).toBeFocused();
  await expect(button(page, "Отменете събитието")).toBeEnabled();
});

test("Changing: the preview, back to the form, sending, withdrawing", async ({
  page,
  app,
}) => {
  addEvent(app);
  await signIn(page, app);
  await open(page, `/my-events/${ID}`);
  await changeTheVenue(page);
  expect(app.database.reviews).toHaveLength(2);

  await page.waitForLoadState("networkidle");
  await button(page, "Оттеглете промяната").click();
  await expect(
    page.getByRole("region", { name: /Промяната е оттеглена/ }),
  ).toBeFocused();
  await expect(
    page.getByRole("link", { name: "Променете събитието" }),
  ).toBeVisible();
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("every step works", async ({ page, app }) => {
    addEvent(app);
    await signIn(page, app);
    await page
      .getByRole("link", { name: /Промяна или отмяна/ })
      .click();
    await changeTheVenue(page);
    await button(page, "Отменете събитието").click();
    await expect(page.locator("#notice")).toBeFocused();
    await button(page, "Върнете събитието").click();
    await expect(page.locator("#notice")).toContainText("отново е в списъка");
  });
});

for (const width of [320, 390]) {
  test(`nothing is cut off or too small at ${width} pixels`, async ({
    page,
    app,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    addEvent(app, "Многодългозаглавиебезинтервали".repeat(4));
    await signIn(page, app);
    for (const path of ["/my-events", `/my-events/${ID}`]) {
      await open(page, path);
      expect(
        await page.evaluate(
          "document.documentElement.scrollWidth - document.documentElement.clientWidth",
        ),
      ).toBe(0);
      expect(
        await page.evaluate(
          `[...document.querySelectorAll("main :is(a, button)")]
            .filter((control) => control.getBoundingClientRect().height < 40)
            .map((control) => control.textContent)`,
        ),
      ).toEqual([]);
    }
  });
}
