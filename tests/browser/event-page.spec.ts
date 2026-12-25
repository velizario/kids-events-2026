import type { Page } from "@playwright/test";

import type { EventRow } from "../stand-in-database";
import { expect, test } from "./app-test";

const ID = "5eed0000-0000-4000-8000-000000000001";
const ADDRESS = `/events/${ID}`;
const TITLE = "Приказка за снежното мече";
const SHARE = "Споделете събитието";
const COPIED = "Връзката е копирана.";
const NOT_COPIED = "Не успяхме да копираме връзката.";
const ORGANISER_LINK = "Към сайта на организатора";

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

async function refuseCopying(page: Page) {
  await page.addInitScript(`
    navigator.clipboard.writeText = () =>
      Promise.reject(new DOMException("No.", "NotAllowedError"));
  `);
}

/** As on a page without HTTPS. */
async function removeClipboard(page: Page) {
  await page.addInitScript(
    'Object.defineProperty(navigator, "clipboard", { value: undefined })',
  );
}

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

test("closing the device's sharing is not an error", async ({ app, page }) => {
  await allowClipboard(page);
  await canShare(page, "AbortError");
  await openEvent(app, page);
  await page.evaluate('navigator.clipboard.writeText("untouched")');

  await shareButton(page).tap();

  await expect.poll(() => shared(page)).toHaveLength(1);
  await expect(announcement(page)).toBeEmpty();
  expect(await copied(page)).toBe("untouched");
});

test("closing the device's sharing clears an earlier message", async ({
  app,
  page,
}) => {
  await refuseCopying(page);
  await canShare(page, "DataError", "AbortError");
  await openEvent(app, page);
  await shareButton(page).tap();
  await expect(announcement(page)).toHaveText(NOT_COPIED);

  await shareButton(page).tap();

  await expect.poll(() => shared(page)).toHaveLength(2);
  await expect(announcement(page)).toBeEmpty();
});

test("sharing that fails copies the address instead", async ({ app, page }) => {
  await allowClipboard(page);
  await canShare(page, "DataError");
  await openEvent(app, page);

  await shareButton(page).tap();

  await expect(announcement(page)).toHaveText(COPIED);
  expect(await copied(page)).toBe(new URL(ADDRESS, app.siteUrl).href);
});

for (const [name, breakClipboard] of [
  ["copying is refused", refuseCopying],
  ["there is no clipboard", removeClipboard],
] as const) {
  test(`the page says so when ${name}`, async ({ app, page }) => {
    await breakClipboard(page);
    await openEvent(app, page);

    await shareButton(page).tap();

    await expect(announcement(page)).toHaveText(NOT_COPIED);
    await expect(page.getByText(NOT_COPIED)).toBeVisible();
  });

  test(`tapping again announces again when ${name}`, async ({ app, page }) => {
    await breakClipboard(page);
    await openEvent(app, page);
    await shareButton(page).tap();
    await expect(announcement(page)).toHaveText(NOT_COPIED);
    // A screen reader speaks what is added, not what merely stays.
    await page.evaluate(`
      new MutationObserver((changes) => {
        for (const node of changes.flatMap((c) => [...c.addedNodes])) {
          window.added = node.textContent;
        }
      }).observe(document.querySelector("[role=status]"), {
        childList: true,
        subtree: true,
      })
    `);

    await shareButton(page).tap();

    await expect
      .poll(() => page.evaluate("window.added"))
      .toBe(NOT_COPIED);
    await expect(announcement(page)).toHaveText(NOT_COPIED);
  });
}

test("the organiser's button doesn't cover a focused share button", async ({
  app,
  page,
}) => {
  await openEvent(app, page, { description: "Ред.\n".repeat(60) });
  const button = shareButton(page);
  await expect(button).toBeVisible();
  const box = 'document.querySelector("article button")';
  // At the very bottom of the screen, where the organiser's button is.
  await page.evaluate(
    `scrollBy(0, ${box}.getBoundingClientRect().bottom - innerHeight)`,
  );

  await button.focus();

  await expect(button).toBeFocused();
  const uncovered = await page.evaluate(`(() => {
    const { left, width, top, bottom } = ${box}.getBoundingClientRect();
    return [top + 1, bottom - 1].every(
      (y) => document.elementFromPoint(left + width / 2, y) === ${box},
    );
  })()`);
  expect(uncovered).toBe(true);
});

test("nothing moves when the share button appears", async ({
  app,
  page,
  browser,
}) => {
  const link = (of: Page) => of.getByRole("link", { name: ORGANISER_LINK });
  const height = (of: Page) =>
    of.evaluate("document.documentElement.scrollHeight");
  const description = "Ред.\n".repeat(60);
  await openEvent(app, page, { description });
  await expect(shareButton(page)).toBeVisible();
  const context = await browser.newContext({
    ...test.info().project.use,
    baseURL: app.siteUrl,
    javaScriptEnabled: false,
  });
  const plain = await context.newPage();
  await openEvent(app, plain, { description });
  await expect(link(plain)).toBeVisible();

  expect(await height(plain)).toBe(await height(page));
  await context.close();
});

for (const width of [320, 390]) {
  test.describe(`on a screen ${width} pixels wide`, () => {
    test.use({ viewport: { width, height: 844 } });

    test("nothing scrolls sideways", async ({ app, page }) => {
      const long = "Непротивоконституционствувателствувайте".repeat(3);
      await refuseCopying(page);
      await openEvent(app, page, {
        title: long,
        description: long,
        venue: long,
        address: long,
        organiser: long,
        unchecked_since: "2026-12-19T03:17:00Z",
      });
      const contentWidth = () =>
        page.evaluate("document.documentElement.scrollWidth");

      await shareButton(page).tap();

      await expect(announcement(page)).toHaveText(NOT_COPIED);
      expect(await contentWidth()).toBe(width);
    });
  });
}

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("there is no share button", async ({ app, page }) => {
    await openEvent(app, page);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITLE);
    await expect(page.getByRole("button")).toHaveCount(0);
  });
});

for (const [screen, width] of [
  ["a phone", 390],
  ["a large phone", 479],
  ["a wide screen", 1280],
] as const) {
  test(`${screen} shows nearly the whole drawing`, async ({ app, page }) => {
    app.database.answerWithEvents([event]);
    await page.setViewportSize({ width, height: 800 });
    await page.goto(ADDRESS);

    const box = (await page.locator("img").boundingBox())!;
    // The drawings are 160 x 100, and fill the width.
    expect(box.height / (box.width * (100 / 160))).toBeGreaterThan(0.9);
  });
}
