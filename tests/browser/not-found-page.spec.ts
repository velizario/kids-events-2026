import type { Page } from "@playwright/test";

import { cardRows, eventRow, expect, test } from "./app-test";

test.use({ viewport: { width: 320, height: 640 } });

test("the page for an unknown address fits a narrow phone", async ({
  page,
}) => {
  expect((await page.goto("/no-such-page"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(320);
});

const header = (page: Page) => page.getByRole("banner");
const pageTitle = (page: Page) => page.getByRole("heading", { level: 1 });

for (const [name, address] of [
  ["an unknown address", "/no-such-page"],
  ["an event that doesn't exist", "/events/no-such-event"],
  ["the terms", "/terms"],
]) {
  test(`the header is whole on a narrow phone: ${name}`, async ({ page }) => {
    await page.goto(address);
    await page.evaluate("document.fonts.ready");

    const link = header(page).getByRole("link", {
      name: "Детски събития в София",
      exact: true,
    });
    await expect(link).toBeInViewport({ ratio: 1 });
    const { height } = (await link.boundingBox())!;
    // Enough to tap, and too little for a second line.
    expect(height).toBeGreaterThanOrEqual(44);
    expect(height).toBeLessThan(56);
    expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(
      320,
    );
  });
}

test("one header stays when an event can't be opened from the list", async ({
  app,
  page,
}) => {
  const rows = cardRows(1);
  app.database.answerWithRows(rows);
  await page.goto("/");

  await page.getByRole("link", { name: rows[0].title, exact: true }).click();

  await expect(pageTitle(page)).toHaveText("Страницата не е намерена");
  await expect(pageTitle(page)).toBeFocused();
  await expect(header(page)).toHaveCount(1);
});

test("one header stays when going back to a list that can't be shown", async ({
  app,
  page,
}) => {
  const rows = cardRows(1);
  app.database.answerWithRows(rows);
  app.database.answerWithEvents([eventRow(rows[0])]);
  await page.goto("/");
  await page.getByRole("link", { name: rows[0].title, exact: true }).click();
  await expect(pageTitle(page)).toHaveText(rows[0].title);
  await page.evaluate("sessionStorage.clear()");
  app.database.answerWith((_request, response) => {
    response.statusCode = 500;
    response.end("{}");
  });

  await page.goBack();

  await expect(pageTitle(page)).toHaveText("Нещо се обърка");
  await expect(header(page)).toHaveCount(1);
});
