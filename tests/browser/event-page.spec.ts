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

const organiserLink = (page: Page) =>
  page.getByRole("link", { name: ORGANISER_LINK });
/** Something of the card, the dates, the place and the description, in order. */
const partsOf = (page: Page) => [
  page.getByRole("heading", { level: 1 }),
  page.getByRole("heading", { level: 3 }),
  page.getByText("Примерен куклен театър"),
  page.getByRole("heading", { name: "За събитието" }),
];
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

/** Six days, of which the page folds the last three. */
const sixDays = Array.from({ length: 6 }, (_, index) => ({
  starts_at: `2099-01-${String(9 + index).padStart(2, "0")}T09:00:00Z`,
  ends_at: null,
}));
const calendarLinks = (page: Page) =>
  page.getByRole("link", { name: "В календара" });

/** Whether nothing lies over the top and the bottom of what has the focus. */
const focusIsUncovered = (page: Page) =>
  page.evaluate(`(() => {
    const focused = document.activeElement;
    const { left, width, top, bottom } = focused.getBoundingClientRect();
    return [top + 1, bottom - 1].every((y) =>
      focused.contains(document.elementFromPoint(left + width / 2, y)),
    );
  })()`);

test("Six days: the rest opens with a keyboard, and the focus stays in view", async ({
  app,
  page,
}) => {
  await openEvent(app, page, { performances: sixDays });
  await expect(calendarLinks(page)).toHaveCount(3);
  await calendarLinks(page).last().focus();

  await page.keyboard.press("Tab");
  const summary = page.locator("summary");
  await expect(summary).toBeFocused();
  await expect(summary).toHaveText("Покажете още 3 дни", { useInnerText: true });
  expect(await focusIsUncovered(page)).toBe(true);
  await page.keyboard.press("Enter");

  await expect(calendarLinks(page)).toHaveCount(6);
  await expect(summary).toBeFocused();
  await expect(summary).toHaveText("Покажете по-малко дни", {
    useInnerText: true,
  });
  for (const place of [3, 4, 5]) {
    await page.keyboard.press("Tab");
    await expect(calendarLinks(page).nth(place)).toBeFocused();
    expect(await focusIsUncovered(page)).toBe(true);
  }
});

test("Page is opened again: the rest is folded, and nothing was sent or stored", async ({
  app,
  page,
}) => {
  await openEvent(app, page, { performances: sixDays });
  await expect(shareButton(page)).toBeVisible();
  const stored = () =>
    page.evaluate(
      "JSON.stringify([document.cookie, { ...localStorage }, { ...sessionStorage }])",
    );
  const before = await stored();
  const sent: string[] = [];
  page.on("request", (request) => sent.push(request.url()));

  await page.locator("summary").tap();
  await expect(calendarLinks(page)).toHaveCount(6);
  expect(sent).toEqual([]);
  expect(await stored()).toBe(before);

  await page.goto(ADDRESS);
  await expect(calendarLinks(page)).toHaveCount(3);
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

    // Regression checks: they passed before the page got its wide layout.
    test("Phone: one part follows another, and the organiser is in reach", async ({
      app,
      page,
    }) => {
      await openEvent(app, page, { description: "Ред.\n".repeat(60) });

      const tops = [];
      for (const part of partsOf(page)) {
        const box = (await part.boundingBox())!;
        expect(box.x).toBeLessThan(width / 2);
        tops.push(box.y);
      }
      expect(tops).toEqual([...tops].sort((one, other) => one - other));
      await expect(organiserLink(page)).toHaveCount(1);
      await expect(organiserLink(page)).toBeInViewport({ ratio: 1 });
      // It is the last thing on the page.
      await organiserLink(page).focus();
      await page.keyboard.press("Shift+Tab");
      await expect(shareButton(page)).toBeFocused();
    });

    test("Narrow phone: a long title and a known end aren't cut off", async ({
      app,
      page,
    }) => {
      await openEvent(app, page, {
        title:
          "Как малкото мече и лисицата Рижка намериха първия сняг в гората край Витоша",
        performances: [{ ...performance, ends_at: "2099-01-09T09:15:00Z" }],
      });

      for (const part of [
        page.getByRole("heading", { level: 1 }),
        page.getByText("10:30–11:15"),
        calendarLinks(page),
        organiserLink(page),
      ]) {
        const box = (await part.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(
        width,
      );
    });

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

test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("Wide screen: the dates stand beside the card, in line with the header", async ({
    app,
    page,
  }) => {
    await openEvent(app, page);

    const [title, dates, place, description] = await Promise.all(
      partsOf(page).map(async (part) => (await part.boundingBox())!),
    );
    for (const beside of [dates, place, (await organiserLink(page).boundingBox())!]) {
      expect(beside.x).toBeGreaterThan(title.x + title.width);
    }
    expect(description.x).toBeLessThan(dates.x);
    expect(description.y).toBeGreaterThan(title.y);
    const card = (await page.locator("article img").boundingBox())!;
    expect(dates.y).toBeLessThan(card.y + card.height);

    // The site's name, the link to the list and the card start at one line.
    const startOf = (link: string) =>
      page.evaluate(`(() => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector("${link}"));
        return range.getBoundingClientRect().left;
      })()`);
    const start = await startOf("main a");
    expect(await startOf("header a")).toBe(start);
    // The picture is 13 pixels inside its card.
    expect(card.x - 13).toBeCloseTo(start as number, 0);
  });

  test("Wide screen: one link to the organiser, and Tab goes in the order of a phone", async ({
    app,
    page,
  }) => {
    await openEvent(app, page);
    await expect(shareButton(page)).toBeVisible();

    await expect(organiserLink(page)).toHaveCount(1);
    await page.getByRole("link", { name: "Към всички събития" }).focus();
    for (const next of [
      calendarLinks(page),
      page.getByRole("link", { name: "Упътване" }),
      organiserLink(page),
      shareButton(page),
    ]) {
      await page.keyboard.press("Tab");
      await expect(next).toBeFocused();
    }
  });

  test("the header of an event that isn't there is in line with its message", async ({
    app,
    page,
  }) => {
    app.database.answerWithEvents([]);
    await page.goto(ADDRESS);

    const name = page.getByRole("banner").getByRole("link");
    const title = page.getByRole("heading", { level: 1 });
    // The link has 8 pixels on each side of its text.
    expect((await name.boundingBox())!.x + 8).toBe(
      (await title.boundingBox())!.x,
    );
  });
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("Six days: the rest opens all the same", async ({ app, page }) => {
    await openEvent(app, page, { performances: sixDays });
    await expect(calendarLinks(page)).toHaveCount(3);

    await page.locator("summary").tap();

    await expect(calendarLinks(page)).toHaveCount(6);
  });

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
