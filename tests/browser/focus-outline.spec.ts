import type { Page } from "@playwright/test";

import { expect, test } from "./app-test";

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

test("what is clicked gets no outline", async ({ page }) => {
  await page.goto("/");
  const summary = page.locator("summary");
  await summary.click();

  await expect(summary).toBeFocused();
  await expect(summary).toHaveCSS("outline-style", "none");
});
