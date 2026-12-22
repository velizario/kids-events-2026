import type { Page } from "@playwright/test";

import { type App, cardRows, eventRow, expect, test } from "./app-test";

const TO_LIST = "Към всички събития";
const TO_LIST_START = "Към началото на списъка";
const ALL_SHOWN = "Това са всички събития.";
const LOADING = "Зареждат се още събития…";
const TRY_AGAIN = "Опитайте отново";

const LOADS = /\/upcoming-events\?/;

const titles = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `Събитие ${from + i}`);

const cards = (page: Page) => page.getByRole("article");
const cardTitles = (page: Page) => page.getByRole("heading", { level: 3 });
const pageTitle = (page: Page) => page.getByRole("heading", { level: 1 });
const cardLink = (page: Page, number: number) =>
  page.getByRole("link", { name: `Събитие ${number}`, exact: true });
const toList = (page: Page) =>
  page.getByRole("link", { name: TO_LIST, exact: true });
const scrollToEnd = (page: Page) =>
  page.evaluate("scrollTo(0, document.body.scrollHeight)");

/** Whether React has taken over the list. */
const scriptsRun = (page: Page) =>
  page
    .getByRole("status")
    .evaluate((element) =>
      Object.keys(element).some((key) => key.startsWith("__reactFiber$")),
    );

/** What the app has asked the database for since the last time. */
function newCalls(app: App) {
  return app.database.calls.splice(0).map((call) => call.path.split("/").pop());
}

/** Opens a list and scrolls until this many of its cards are shown. */
async function openList(
  app: App,
  page: Page,
  { count, shown, address = "/" }: {
    count: number;
    shown: number;
    address?: string;
  },
) {
  const rows = cardRows(count);
  app.database.answerWithRows(rows);
  app.database.answerWithEvents(rows.map(eventRow));
  await page.goto(address);
  for (let loaded = 25; loaded < shown; loaded += 25) {
    await expect(cards(page)).toHaveCount(loaded);
    await scrollToEnd(page);
  }
  await expect(cards(page)).toHaveCount(shown);
}

/** Opens a card's event, and gives the card's place on the screen before that. */
async function openEvent(page: Page, number: number) {
  const link = cardLink(page, number);
  await link.scrollIntoViewIfNeeded();
  const place = await link.boundingBox();
  await link.tap();
  await expect(pageTitle(page)).toHaveText(`Събитие ${number}`);
  return place;
}

for (const [way, goBack] of [
  ["the browser", (page: Page) => page.goBack()],
  ["the event page's link", (page: Page) => toList(page).tap()],
] as const) {
  test(`going back through ${way} keeps the cards and the place`, async ({
    app,
    page,
  }) => {
    await openList(app, page, { count: 100, shown: 75 });
    const place = await openEvent(page, 60);
    newCalls(app);

    await goBack(page);

    await expect(cardLink(page, 60)).toBeFocused();
    await expect(cardLink(page, 60)).toBeInViewport();
    expect(await cardLink(page, 60).boundingBox()).toEqual(place);
    await expect(cardTitles(page)).toHaveText(titles(1, 75));
    // It was opened from its first page, wherever loading has come to.
    await expect(page.getByText(TO_LIST_START)).toHaveCount(0);
    await expect(page).toHaveURL("/");
    expect(newCalls(app)).toEqual([]);
  });
}

test("scrolling on after returning adds the next cards", async ({
  app,
  page,
}) => {
  await openList(app, page, { count: 80, shown: 50 });
  const [first] = app.database.calls;
  await openEvent(page, 30);
  await page.goBack();
  await expect(cards(page)).toHaveCount(50);
  app.database.calls.length = 0;

  await scrollToEnd(page);

  await expect(cardTitles(page)).toHaveText(titles(1, 75));
  // Still the moment of the first page, or ended events would shift the cards.
  expect(app.database.calls.map((call) => call.body.as_of)).toEqual([
    first.body.as_of,
  ]);
});

test("the list is there without a connection", async ({ app, page }) => {
  await openList(app, page, { count: 60, shown: 50 });
  await openEvent(page, 40);
  await page.context().setOffline(true);

  await page.goBack();

  await expect(cardTitles(page)).toHaveText(titles(1, 50));
  await expect(cardLink(page, 40)).toBeFocused();
});

test("an event opened from a shared link leads to the start of the list", async ({
  app,
  page,
}) => {
  // The same tab has kept a longer list, which must not come back here.
  await openList(app, page, { count: 60, shown: 50 });
  await page.goto(`/events/${cardRows(1)[0].event_id}`);

  await toList(page).tap();

  await expect(page).toHaveURL("/");
  await expect(cardTitles(page)).toHaveText(titles(1, 25));
  await expect(cardLink(page, 1)).toBeInViewport();
});

test("reloading the event page doesn't lose the list", async ({
  app,
  page,
}) => {
  await openList(app, page, { count: 60, shown: 50 });
  await openEvent(page, 40);
  await page.reload();
  // The button is there once scripts run, and so the link goes back.
  await expect(page.getByRole("button", { name: "Споделете" })).toBeVisible();

  await toList(page).tap();

  await expect(cardTitles(page)).toHaveText(titles(1, 50));
  await expect(cardLink(page, 40)).toBeFocused();
  await expect(cardLink(page, 40)).toBeInViewport();
});

test("the link to the list can still be opened in a new tab", async ({
  app,
  page,
}) => {
  await openList(app, page, { count: 60, shown: 50 });
  await openEvent(page, 40);
  const opened = page.context().waitForEvent("page");

  await toList(page).click({ modifiers: ["ControlOrMeta"] });

  await expect(cardTitles(await opened)).toHaveText(titles(1, 25));
  await expect(pageTitle(page)).toHaveText("Събитие 40");
});

test("the focus goes to the card of the opened day", async ({ app, page }) => {
  const [friday] = cardRows(1);
  app.database.answerWithRows([friday, { ...friday, day: "2027-01-09" }]);
  app.database.answerWithEvents([eventRow(friday)]);
  await page.goto("/");
  const saturday = cards(page).nth(1).getByRole("link");
  await saturday.tap();
  await expect(pageTitle(page)).toHaveText(friday.title);

  await page.goBack();

  await expect(saturday).toBeFocused();
});

test("only returning moves the focus, not a reload of the list", async ({
  app,
  page,
}) => {
  await openList(app, page, { count: 3, shown: 3 });
  await openEvent(page, 2);
  await page.goBack();
  await expect(cardLink(page, 2)).toBeFocused();

  await page.reload();

  await expect(cards(page)).toHaveCount(3);
  await expect.poll(() => scriptsRun(page)).toBe(true);
  await expect(cardLink(page, 2)).not.toBeFocused();
});

test("a list opened in the middle returns as such", async ({ app, page }) => {
  await openList(app, page, { count: 60, shown: 25, address: "/?page=2" });
  await scrollToEnd(page);
  await expect(cardTitles(page)).toHaveText(titles(26, 60));
  await openEvent(page, 55);

  await toList(page).tap();

  await expect(cardTitles(page)).toHaveText(titles(26, 60));
  await expect(page).toHaveURL("/?page=2");
  await expect(page.getByText(TO_LIST_START)).toBeVisible();
  await expect(page.getByText(ALL_SHOWN)).toHaveCount(1);
  await expect(page.getByText(LOADING)).toHaveCount(0);
});

test("a list whose load had failed goes on by itself after returning", async ({
  app,
  page,
}) => {
  await page.route(LOADS, (route) => route.abort());
  await openList(app, page, { count: 60, shown: 25 });
  await scrollToEnd(page);
  await expect(page.getByRole("button", { name: TRY_AGAIN })).toBeVisible();
  await openEvent(page, 25);
  await page.unroute(LOADS);

  await page.goBack();

  await expect(cardLink(page, 25)).toBeFocused();
  await expect(cardTitles(page)).toHaveText(titles(1, 50));
});

test("a list is kept for an hour, and then asked for again", async ({
  app,
  page,
}) => {
  await page.clock.install();
  await openList(app, page, { count: 3, shown: 3 });
  await openEvent(page, 2);
  app.database.answerWithRows(cardRows(2));

  await page.clock.fastForward("58:00");
  await page.goBack();
  await expect(cardTitles(page)).toHaveText(titles(1, 3));

  await page.goForward();
  await expect(pageTitle(page)).toHaveText("Събитие 2");
  await page.clock.fastForward("03:00");
  await page.goBack();
  await expect(cardTitles(page)).toHaveText(titles(1, 2));
});

test("a kept list that can't be read is asked for again", async ({
  app,
  page,
}) => {
  await openList(app, page, { count: 60, shown: 50 });
  await openEvent(page, 10);

  for (const unreadable of ["{", "null", '{"cards":[]}']) {
    const spoiled = await page.evaluate(`(() => {
      const kept = Object.keys(sessionStorage).filter(
        (key) => !key.startsWith("react-router"),
      );
      for (const key of kept) {
        sessionStorage.setItem(key, ${JSON.stringify(unreadable)});
      }
      return kept.length;
    })()`);
    expect(spoiled).toBe(1);
    newCalls(app);

    await page.goBack();

    await expect(cardLink(page, 1)).toHaveCount(1);
    expect(newCalls(app)).toContain("upcoming_event_cards");
    await page.goForward();
    await expect(pageTitle(page)).toHaveText("Събитие 10");
  }
});

test.describe("when the browser blocks storage", () => {
  // React Router's scroll restoration reports the same blocked storage itself,
  // before the page starts. An error with another message still fails the test.
  const BLOCKED = "Storage is blocked in this test.";
  test.use({ allowedError: BLOCKED });

  test("going back gives the list from the start", async ({ app, page }) => {
    await page.addInitScript(`
      Object.defineProperty(window, "sessionStorage", {
        get() { throw new DOMException("${BLOCKED}", "SecurityError"); },
      });
    `);
    await openList(app, page, { count: 60, shown: 50 });
    // Far down, where React Router alone would return to.
    await openEvent(page, 40);
    newCalls(app);

    await page.goBack();

    await expect(cardLink(page, 1)).toBeInViewport();
    await expect(cardTitles(page)).toHaveText(titles(1, 25));
    expect(newCalls(app)).toEqual(["upcoming_event_cards"]);
  });
});
