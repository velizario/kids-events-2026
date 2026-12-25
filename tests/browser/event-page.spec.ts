import type { Page } from "@playwright/test";

import type { EventRow } from "../stand-in-database";
import { expect, test } from "./app-test";

const ID = "5eed0000-0000-4000-8000-000000000001";
const ADDRESS = `/events/${ID}`;
const TITLE = "Приказка за снежното мече";
const SHARE = "Споделете събитието";
const COPIED = "Връзката е копирана.";

const performance = { starts_at: "2099-01-09T08:30:00Z", ends_at: null };

const event: EventRow = {
  event_id: ID,
  title: TITLE,
  category: "theatre",
  area: "Център",
  age_min: 3,
  age_max: 7,
  price_min: 8,
  price_max: 8,
  description: "Малко мече търси първия сняг.",
  venue: "Примерен куклен театър",
  address: "ул. „Примерна“ 1",
  organiser: "Трупа „Снежинка“",
  organiser_url: "https://example.org/meche",
  performances: [performance],
  last_performance: performance,
  checked_at: null,
};
const shareButton = (page: Page) => page.getByRole("button", { name: SHARE });
const announcement = (page: Page) => page.getByRole("status");

/** What the page has given to the device's sharing. */
const shared = (page: Page) => page.evaluate("window.shared");

// What runs in the browser is text: the tests are checked without its types.

/**
 * Headless Chromium can't share, so this stands in for a device that can. Each
 * time it fails with the next of these errors, and then it works.
 */
async function canShare(
  page: Page,
  ...failures: ("AbortError" | "DataError")[]
) {
  await page.addInitScript(`
    window.shared = [];
    const failures = ${JSON.stringify(failures)};
    navigator.share = async (data) => {
      window.shared.push(data);
      const failure = failures.shift();
      if (failure) throw new DOMException("No.", failure);
    };
  `);
}

const allowClipboard = (page: Page) =>
  page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
const copied = (page: Page) => page.evaluate("navigator.clipboard.readText()");

async function openEvent(
  app: { database: { answerWithEvents(rows: EventRow[]): void } },
  page: Page,
  changes: Partial<EventRow> = {},
  address = ADDRESS,
) {
  app.database.answerWithEvents([{ ...event, ...changes }]);
  await page.goto(address);
}

test("a device that can share gets the title and address", async ({
  app,
  page,
}) => {
  await canShare(page);
  await openEvent(app, page, {}, `${ADDRESS}?from=chat#top`);

  await shareButton(page).tap();

  await expect
    .poll(() => shared(page))
    .toEqual([{ title: TITLE, url: new URL(ADDRESS, app.siteUrl).href }]);
  await expect(announcement(page)).toBeEmpty();
});

test("a device without sharing copies the address and says so", async ({
  app,
  page,
}) => {
  await allowClipboard(page);
  await openEvent(app, page, {}, `${ADDRESS}?from=chat#top`);
  await expect(announcement(page)).toBeEmpty();
  // Screen readers follow the element they found first, so it must stay.
  const region = (await announcement(page).elementHandle())!;

  await shareButton(page).tap();

  await expect(announcement(page)).toHaveText(COPIED);
  await expect(page.getByText(COPIED)).toBeVisible();
  expect(await region.textContent()).toBe(COPIED);
  expect(await copied(page)).toBe(new URL(ADDRESS, app.siteUrl).href);
});
