import type { Page, Request } from "@playwright/test";
import { type App, cardRows, eventRow, expect, test } from "./app-test";

const ALL_SHOWN = "Това са всички събития.";
const LOADING = "Зареждат се още събития…";
const FAILED = "Не успяхме да заредим още събития.";
const TRY_AGAIN = "Опитайте отново";

const titles = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `Събитие ${from + i}`);

const cards = (page: Page) => page.getByRole("article");
const cardTitles = (page: Page) => page.getByRole("heading", { level: 3 });
const announcement = (page: Page) => page.getByRole("status");
/** A message that a parent sees. The live region can hold the same text. */
const message = (page: Page, text: string) =>
  page.getByText(text).and(page.locator(":not([role=status])"));
const loading = (page: Page) => message(page, LOADING);
const tryAgain = (page: Page) => page.getByRole("button", { name: TRY_AGAIN });

/**
 * Scrolls and waits for two drawn frames: the browser looks for the end of the
 * list once for each frame, so by then the page knows where the end is.
 */
const scroll = (page: Page, top: string) =>
  page.evaluate(`new Promise((done) => {
    scrollTo(0, ${top});
    requestAnimationFrame(() => requestAnimationFrame(done));
  })`);
const scrollToStart = (page: Page) => scroll(page, "0");
/** Leaves this many screens between the bottom of the screen and the end. */
const scrollToEnd = (page: Page, screensLeft = 0) =>
  scroll(
    page,
    `document.body.scrollHeight - innerHeight * ${1 + screensLeft}`,
  );

/** For pages where nothing visible changes when React takes over. */
const waitForReact = (page: Page, element = announcement(page)) =>
  expect
    .poll(() =>
      element.evaluate((element) =>
        Object.keys(element).some((key) => key.startsWith("__reactFiber$")),
      ),
    )
    .toBe(true);

const LOADS = /\/upcoming-events\?/;

/** The loads that the page has asked for so far, and how many ran at once. */
function watchLoads(page: Page) {
  const loads = { pages: [] as string[], moments: [] as string[], most: 0 };
  let running = 0;
  const ended = (request: Request) => {
    if (LOADS.test(request.url())) running--;
  };
  page.on("request", (request) => {
    if (!LOADS.test(request.url())) return;
    const query = new URL(request.url()).searchParams;
    loads.pages.push(query.get("page")!);
    loads.moments.push(query.get("from")!);
    loads.most = Math.max(loads.most, ++running);
  });
  page.on("requestfinished", ended);
  page.on("requestfailed", ended);
  return loads;
}

async function loseConnection(page: Page) {
  await page.route(LOADS, (route) => route.abort());
  return () => page.unroute(LOADS);
}

test("100 cards come 25 at a time, then the end message", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(100));
  const loads = watchLoads(page);
  await page.goto("/");
  await expect(cards(page)).toHaveCount(25);

  for (const count of [50, 75, 100]) {
    await expect(page.getByText(ALL_SHOWN)).toHaveCount(0);
    await scrollToEnd(page);
    await expect(cards(page)).toHaveCount(count);
  }

  await expect(message(page, ALL_SHOWN)).toBeVisible();
  await expect(loading(page)).toHaveCount(0);
  await expect(cardTitles(page)).toHaveText(titles(1, 100));
  await expect(page.getByRole("region")).toHaveCount(2);
  expect(loads.pages).toEqual(["2", "3", "4"]);
  expect(loads.most).toBe(1);
});

test("a lost connection keeps the cards, and trying again adds the next", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(60));
  const loads = watchLoads(page);
  const reconnect = await loseConnection(page);
  await page.goto("/");

  await scrollToEnd(page);

  await expect(tryAgain(page)).toBeInViewport();
  await expect(message(page, FAILED)).toBeVisible();
  await expect(announcement(page)).toHaveText(FAILED);
  await expect(cards(page)).toHaveCount(25);
  await expect(loading(page)).toHaveCount(0);

  await reconnect();
  await scrollToStart(page);
  await scrollToEnd(page);
  await expect(tryAgain(page)).toBeInViewport();
  expect(loads.pages, "it is not tried again by itself").toEqual(["2"]);

  await tryAgain(page).tap();

  await expect(cards(page)).toHaveCount(50);
  await expect(cardTitles(page)).toHaveText(titles(1, 50));
  await expect(page.getByText(FAILED)).toHaveCount(0);
  await expect(tryAgain(page)).toHaveCount(0);
  expect(loads.pages).toEqual(["2", "2"]);
});

const pageTitle = (page: Page) => page.getByRole("heading", { level: 1 });
const cardLink = (page: Page, title: string) =>
  page.getByRole("link", { name: title, exact: true });

/** Opens a list of this many cards, each with an event behind it. */
async function openList(
  app: App,
  page: Page,
  count = 3,
) {
  const rows = cardRows(count);
  app.database.answerWithRows(rows);
  app.database.answerWithEvents(rows.map(eventRow));
  await page.goto("/");
  await waitForReact(page);
  return rows;
}

test("a screen reader goes on from the title of the opened event", async ({
  app,
  page,
}) => {
  const rows = await openList(app, page, 20);
  const { title } = rows[19];

  await cardLink(page, title).focus();
  await page.keyboard.press("Enter");

  await expect(pageTitle(page)).toHaveText(title);
  await expect(pageTitle(page)).toBeFocused();
  // The page starts at its top, with the way back in sight.
  await expect(page.getByRole("link").first()).toBeInViewport();
});
