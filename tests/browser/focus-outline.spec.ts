import type { Page } from "@playwright/test";

import { cardRows, eventRow, expect, test } from "./app-test";

/** The tests are checked without the browser's types. */
type FocusShown = { matches(selector: string): boolean };

const OUTLINE = {
  "outline-style": "solid",
  "outline-width": "3px",
  "outline-offset": "2px",
  "outline-color": "rgb(184, 40, 58)",
};

for (const [kind, address, find] of [
  ["a link", "/terms", (page: Page) => page.getByRole("main").getByRole("link")],
  ["a text field", "/submit-event", (page: Page) => page.getByRole("textbox")],
  ["a list of choices", "/submit-event", (page: Page) => page.getByRole("combobox")],
  ["a box to tick", "/submit-event", (page: Page) => page.getByRole("checkbox")],
  ["a button", "/submit-event", (page: Page) => page.getByRole("button")],
  ["what opens the filters", "/", (page: Page) => page.locator("summary")],
] as const) {
  test(`the keyboard focus has the site's outline on ${kind}`, async ({
    page,
  }) => {
    await page.goto(address);
    const control = find(page).first();
    // After a key the browser shows also the focus that a script gives.
    await page.keyboard.press("Tab");
    await control.focus();

    for (const [property, value] of Object.entries(OUTLINE)) {
      await expect(control).toHaveCSS(property, value);
    }
  });
}

test("the outline of the site's name isn't cut off at the top", async ({
  page,
}) => {
  await page.goto("/terms");
  await page.keyboard.press("Tab");

  const link = page.getByRole("banner").getByRole("link");
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
  // The link starts at the edge of the screen, so its outline is inside it.
  await expect(link).toHaveCSS("outline-offset", "-3px");
});

test("the outline is white on the dark foot of the page", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");

  const links = page.getByRole("contentinfo").getByRole("link");
  await expect(links).toHaveCount(2);
  for (const link of await links.all()) {
    await link.focus();
    for (const [property, value] of Object.entries({
      ...OUTLINE,
      "outline-color": "rgb(255, 255, 255)",
    })) {
      await expect(link).toHaveCSS(property, value);
    }
  }
  await expect(page.getByRole("contentinfo")).toHaveCSS(
    "background-color",
    "rgb(44, 58, 88)",
  );
});

test("the outline of the dark button is apart from it, on the sky", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("Tab");

  const button = page.getByRole("link", { name: "Изпратете събитие" });
  await expect(button).toBeFocused();
  await expect(button).toHaveCSS("background-color", "rgb(31, 42, 68)");
  for (const [property, value] of Object.entries(OUTLINE)) {
    await expect(button).toHaveCSS(property, value);
  }
  await expect(page.getByRole("banner")).toHaveCSS(
    "background-color",
    "rgb(220, 239, 244)",
  );
});

test("a title that gets the focus after a key has no outline", async ({
  app,
  page,
}) => {
  // More than one page, so that there is a link that goes with the scripts.
  const rows = cardRows(26);
  const [card] = rows;
  app.database.answerWithRows(rows);
  app.database.answerWithEvents([eventRow(card)]);
  const title = page.getByRole("heading", { level: 1 });

  for (const text of [card.title, "Страницата не е намерена"]) {
    await page.goto("/");
    const link = page.getByRole("link", { name: card.title, exact: true });
    await link.focus();
    // Only with scripts is it opened in the page, which moves the focus.
    await expect(page.getByRole("link", { name: "Още събития" })).toHaveCount(0);
    await page.keyboard.press("Enter");

    await expect(title).toHaveText(text);
    await expect(title).toBeFocused();
    expect(await title.evaluate((h1: FocusShown) => h1.matches(":focus-visible"))).toBe(true);
    await expect(title).toHaveCSS("outline-style", "none");
    // The next time the event is gone.
    app.database.answerWithEvents([]);
  }
});

test("what is clicked gets no outline", async ({ page }) => {
  await page.goto("/");
  const summary = page.locator("summary");
  await summary.click();

  await expect(summary).toBeFocused();
  await expect(summary).toHaveCSS("outline-style", "none");
});
