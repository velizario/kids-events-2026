import type { Page } from "@playwright/test";

import { expect, test } from "./app-test";

test.use({ sendsEmails: true });

const ID = "5eed0000-0000-4000-8000-000000000001";
const EVENT = `/events/${ID}`;
const performance = { starts_at: "2099-01-09T08:30:00Z", ends_at: null };

const kinds = (page: Page) =>
  page.getByRole("radiogroup", { name: "Какво не е вярно", exact: true });
const kind = (page: Page, name: string) =>
  kinds(page).getByRole("radio", { name, exact: true });
const message = (page: Page) => page.getByLabel(/^Какво е вярното/);
const send = (page: Page) =>
  page.getByRole("button", { name: "Изпратете", exact: true });

test.beforeEach(({ app }) => {
  app.database.answerWithEvents([
    {
      event_id: ID,
      title: "Приказка за мечето",
      category: "theatre",
      area: null,
      age_min: null,
      age_max: null,
      price_min: null,
      price_max: null,
      description: null,
      venue: null,
      address: null,
      organiser: null,
      organiser_url: "https://organiser.example.test/",
      performances: [performance],
      last_performance: performance,
      checked_at: null,
    },
  ]);
});

for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? "with scripts" : "without scripts", () => {
    test.use({ javaScriptEnabled });

    test("Wrong time: correcting the form, sending it and going back", async ({
      page,
      app,
    }) => {
      await page.goto(EVENT);
      await page.getByRole("link", { name: "Съобщете за грешка" }).click();
      await page.waitForLoadState("networkidle");
      await message(page).fill("Започва в 11");
      await send(page).click();
      await expect(kind(page, "Датата или часът")).toBeFocused();
      await expect(kinds(page).getByRole("radio", { checked: true })).toHaveCount(
        0,
      );
      await expect(kinds(page)).toHaveAccessibleDescription(
        "Изберете какво не е вярно.",
      );
      await expect(message(page)).toHaveValue("Започва в 11");

      await kind(page, "Мястото").check();
      await kind(page, "Датата или часът").check();
      await expect(kind(page, "Мястото")).not.toBeChecked();
      await send(page).click();
      await expect(
        page.getByRole("heading", { name: "Благодарим ви!" }),
      ).toBeVisible();
      expect(app.database.reports.map(({ due }) => due)).toMatchObject([
        { problem: "time" },
      ]);
      await page.getByRole("link", { name: "Обратно към събитието" }).click();
      await expect(page).toHaveURL(new RegExp(`${EVENT}$`));
    });
  });
}

test("opening the site and following the link to the organiser is counted", async ({
  page,
  app,
}) => {
  // The browser names itself as headless, which isn't counted.
  await page.setExtraHTTPHeaders({
    "User-Agent": "Mozilla/5.0 (Linux; Android 16) Chrome/143.0.0.0 Mobile",
  });
  await page.route("https://organiser.example.test/", (route) =>
    route.fulfill({ body: "Организатор" }),
  );
  await page.goto(EVENT, { waitUntil: "networkidle" });
  await expect.poll(() => app.database.counted).toEqual(["visit", "view"]);
  await page.getByRole("link", { name: "Към сайта на организатора" }).click();
  await expect
    .poll(() => app.database.counted)
    .toEqual(["visit", "view", "click"]);
});
