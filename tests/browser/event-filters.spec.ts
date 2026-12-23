import type { Page } from "@playwright/test";

import { cardRows, expect, test } from "./app-test";

const EVERYTHING =
  "day=1&day=2&day=3&day=4&day=5&day=6&day=7&time=morning&time=afternoon&time=evening&age=12&category=theatre&category=workshop&category=concert&category=museum&category=festival&category=sport&category=other&area=krasna-polyana&price=free";

const panel = (page: Page) => page.getByRole("group").filter({
  has: page.getByText("Филтри", { exact: true }),
}).first();
const openPanel = (page: Page) =>
  page.getByText("Филтри", { exact: true }).click();
const box = (page: Page, name: string) => page.getByRole("checkbox", { name });
const list = (page: Page, name: string) => page.getByRole("combobox", { name });
const apply = (page: Page) =>
  page.getByRole("button", { name: "Покажете събитията" });

/** The tests' types know no browser elements. */
const sizes = (element: unknown) => {
  const { scrollWidth, clientWidth } = element as Record<string, number>;
  return { scrollWidth, clientWidth };
};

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

test("filters can be chosen with a keyboard", async ({ app, page }) => {
  app.database.answerWithRows(cardRows(1));
  await page.goto("/");

  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(box(page, "Понеделник")).toBeFocused();
  await page.keyboard.press("Space");
  await list(page, "Цена").focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await expect(apply(page)).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(
    page.getByText("Избрани филтри: понеделник, безплатно"),
  ).toBeVisible();
});

test("what is chosen before the scripts run stays chosen", async ({
  app,
  page,
}) => {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    (address) => address.origin === new URL(app.siteUrl).origin,
    async (route) => {
      if (route.request().resourceType() === "script") await released;
      await route.continue();
    },
  );
  app.database.answerWithRows(cardRows(30));
  await page.goto("/", { waitUntil: "commit" });
  await openPanel(page);
  await box(page, "Събота").check();
  await list(page, "Възраст на детето").selectOption("5 г.");
  await list(page, "Район").selectOption("Лозенец");
  await expect(page.getByRole("link", { name: "Още събития" })).toHaveCount(1);

  release();

  // The link goes away once React has taken over.
  await expect(page.getByRole("link", { name: "Още събития" })).toHaveCount(0);
  await expect(box(page, "Събота")).toBeChecked();
  await expect(list(page, "Възраст на детето")).toHaveValue("5");
  await expect(list(page, "Район")).toHaveValue("lozenets");
});

for (const width of [320, 390]) {
  test(`everything chosen fits a screen ${width} pixels wide`, async ({
    app,
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 });
    app.database.answerWithRows(cardRows(1));
    await page.goto(`/?${EVERYTHING}`);
    await openPanel(page);

    expect(
      await page.evaluate("document.documentElement.scrollWidth"),
    ).toBeLessThanOrEqual(width);
    const choices = panel(page).locator("fieldset label, select, button");
    await expect(choices).toHaveCount(17 + 3 + 1);
    for (const choice of await choices.all()) {
      await choice.scrollIntoViewIfNeeded();
      const place = (await choice.boundingBox())!;
      expect(place.x).toBeGreaterThanOrEqual(0);
      expect(place.x + place.width).toBeLessThanOrEqual(width);
      expect(place.height).toBeGreaterThanOrEqual(44);
      // Its text isn't cut off.
      const { scrollWidth, clientWidth } = await choice.evaluate(sizes);
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    }
  });
}

test("a chosen option has a tick, not only a colour", async ({ app, page }) => {
  app.database.answerWithRows(cardRows(1));
  await page.goto("/");
  await openPanel(page);

  await page.getByText("Събота", { exact: true }).tap();

  const chosen = box(page, "Събота");
  await expect(chosen).toBeChecked();
  // The browser's own box, which draws the tick.
  await expect(chosen).toHaveCSS("appearance", "auto");
  await expect(chosen).toHaveCSS("opacity", "1");
  expect((await chosen.boundingBox())!.width).toBeGreaterThanOrEqual(16);
});
