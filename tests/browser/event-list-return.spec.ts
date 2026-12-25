import type { Page } from "@playwright/test";

import { type App, cardRows, eventRow, expect, test } from "./app-test";

const TO_LIST = "Към всички събития";
const TO_LIST_START = "Към началото на списъка";
const TRY_AGAIN = "Опитайте отново";

const OUTDATED = "Списъкът може да е остарял.";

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

/** What screen readers hear about refreshing the list. */
const refreshRegion = (page: Page) => page.getByRole("log");
const notice = (page: Page) =>
  page.getByRole("paragraph").filter({ hasText: OUTDATED });
const tryAgain = (page: Page) => page.getByRole("button", { name: TRY_AGAIN });
const scrollPlace = (page: Page) => page.evaluate("scrollY");

/** The signs of a return, all at once as browsers can give them. */
const comeBack = (page: Page) =>
  page.evaluate(`
    document.dispatchEvent(new Event("visibilitychange"));
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    dispatchEvent(new Event("focus"));
  `);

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

test("without a connection the old list stays, with a notice", async ({
  app,
  page,
}) => {
  await page.clock.install();
  await openList(app, page, { count: 80, shown: 50 });
  const [first] = app.database.calls;
  await cardLink(page, 30).scrollIntoViewIfNeeded();
  const place = await scrollPlace(page);
  await page.clock.fastForward("12:00:00");
  await page.context().setOffline(true);

  await comeBack(page);

  await expect(notice(page)).toBeInViewport({ ratio: 1 });
  await expect(tryAgain(page)).toBeInViewport({ ratio: 1 });
  await expect(refreshRegion(page)).toHaveText(OUTDATED);
  await expect(cardTitles(page)).toHaveText(titles(1, 50));
  expect(await scrollPlace(page)).toBe(place);

  // The old list still goes on, with the moment it was made for.
  await page.context().setOffline(false);
  app.database.calls.length = 0;
  await scrollToEnd(page);
  await expect(cardTitles(page)).toHaveText(titles(1, 75));
  expect(app.database.calls.map((call) => call.body.as_of)).toEqual([
    first.body.as_of,
  ]);
  await expect(notice(page)).toBeInViewport({ ratio: 1 });
});
