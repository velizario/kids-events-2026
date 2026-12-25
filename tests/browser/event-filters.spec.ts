import type { Page } from "@playwright/test";

import { cardRows, expect, test } from "./app-test";
const openPanel = (page: Page) =>
  page.getByText("Филтри", { exact: true }).click();
const box = (page: Page, name: string) => page.getByRole("checkbox", { name });
const list = (page: Page, name: string) => page.getByRole("combobox", { name });
const apply = (page: Page) =>
  page.getByRole("button", { name: "Покажете събитията" });

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the button opens the filtered list, and its next part keeps the filters", async ({
    app,
    page,
  }) => {
    app.database.answerWithRows(cardRows(30));
    await page.goto("/");

    await openPanel(page);
    await box(page, "Събота").check();
    await list(page, "Възраст на детето").selectOption("5 г.");
    await apply(page).click();

    await expect(page.getByText("Избрани филтри: събота, дете на 5 г.")).toBeVisible();
    await expect(box(page, "Събота")).toBeHidden();
    await page.getByRole("link", { name: "Още събития" }).click();
    await expect(page.getByRole("article")).toHaveCount(5);
    expect(app.database.calls.slice(1).map((call) => call.body)).toEqual(
      [0, 25].map((offset) =>
        expect.objectContaining({
          page_offset: offset,
          on_weekdays: [6],
          for_age: 5,
        }),
      ),
    );
  });
});

/** What screen readers hear about a new list. */
const news = (page: Page) => page.getByRole("log");
const NEW_LIST = "Списъкът е обновен.";
const cards = (page: Page) => page.getByRole("article");
const scrollPlace = (page: Page) => page.evaluate("scrollY");

/** Until React has taken over, the list has a link to its next page. */
const waitForScripts = (page: Page) =>
  expect(page.getByRole("link", { name: "Още събития" })).toHaveCount(0);

async function chooseSaturday(page: Page) {
  await openPanel(page);
  await box(page, "Събота").check();
  await apply(page).click();
  await expect(page).toHaveURL(/\/\?day=6$/);
}

test("applying gives a short address and a new list from its top", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(30));
  await page.goto("/");
  await waitForScripts(page);
  await page.evaluate("window.samePage = true");
  app.database.answerWithRows(cardRows(28));

  await chooseSaturday(page);

  await expect(page.getByText("Избрани филтри: събота")).toBeVisible();
  await expect(news(page)).toHaveText(NEW_LIST);
  await expect(box(page, "Събота")).toBeHidden();
  await expect(cards(page)).toHaveCount(25);
  expect(await scrollPlace(page)).toBe(0);
  await expect(
    page.getByRole("heading", { name: "Предстоящи събития" }),
  ).toBeFocused();
  expect(await page.evaluate("window.samePage")).toBe(true);
});
const shortcut = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true });
const marked = (page: Page) => page.locator('main a[aria-current="true"]');

test("Other filters were chosen: a shortcut gives a new list from its top", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(30));
  await page.goto("/?age=5");
  await waitForScripts(page);
  await page.evaluate("window.samePage = true");
  await openPanel(page);
  await shortcut(page, "Сутрин").scrollIntoViewIfNeeded();
  app.database.answerWithRows(cardRows(28));

  await shortcut(page, "Сутрин").click();

  await expect(page).toHaveURL(/\/\?time=morning$/);
  await expect(
    page.getByText("Избрани филтри: сутрин", { exact: true }),
  ).toBeVisible();
  await expect(marked(page)).toHaveText(["Сутрин"]);
  await expect(news(page)).toHaveText(NEW_LIST);
  await expect(cards(page)).toHaveCount(25);
  await expect(box(page, "Събота")).toBeHidden();
  expect(await scrollPlace(page)).toBe(0);
  await expect(
    page.getByRole("heading", { name: "Предстоящи събития" }),
  ).toBeFocused();
  expect(await page.evaluate("window.samePage")).toBe(true);
});
