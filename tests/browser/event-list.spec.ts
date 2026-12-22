import type { Page, Request } from "@playwright/test";

import { cardRows, expect, test } from "./app-test";

const ALL_SHOWN = "Това са всички събития.";
const LOADING = "Зареждат се още събития…";
const FAILED = "Не успяхме да заредим още събития.";
const TRY_AGAIN = "Опитайте отново";
const MORE = "Още събития";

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
const waitForReact = (page: Page) =>
  expect
    .poll(() =>
      announcement(page).evaluate((element) =>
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

/** Keeps every load waiting until the returned function lets them go on. */
async function holdLoads(page: Page) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(LOADS, async (route) => {
    await released;
    await route.continue();
  });
  return release;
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

test("every load sends the moment of the first page", async ({ app, page }) => {
  app.database.answerWithRows(cardRows(70));
  const loads = watchLoads(page);
  await page.goto("/");

  await scrollToEnd(page);
  await expect(cards(page)).toHaveCount(50);
  await scrollToEnd(page);
  await expect(cards(page)).toHaveCount(70);

  const [first, ...later] = app.database.calls.map((call) => call.body.as_of);
  expect(later).toEqual([first, first]);
  expect(loads.moments).toEqual([first, first]);
});

test("loading starts one screen before the end", async ({ app, page }) => {
  app.database.answerWithRows(cardRows(60));
  const loads = watchLoads(page);
  await page.goto("/");
  await expect(loading(page)).toHaveCount(1);

  await scrollToEnd(page, 1.5);
  await expect(announcement(page)).toBeEmpty();
  expect(loads.pages).toEqual([]);

  await scrollToEnd(page, 0.5);
  await expect(cards(page)).toHaveCount(50);
  expect(loads.pages).toEqual(["2"]);
});

test("exactly one page of cards loads nothing more", async ({ app, page }) => {
  app.database.answerWithRows(cardRows(25));
  const loads = watchLoads(page);
  await page.goto("/");
  await expect(cards(page)).toHaveCount(25);
  await waitForReact(page);

  await scrollToEnd(page);

  await expect(message(page, ALL_SHOWN)).toBeInViewport();
  await expect(loading(page)).toHaveCount(0);
  await expect(announcement(page)).toBeEmpty();
  expect(loads.pages).toEqual([]);
});

test("scrolling during a load doesn't start another", async ({ app, page }) => {
  app.database.answerWithRows(cardRows(60));
  const loads = watchLoads(page);
  const release = await holdLoads(page);
  await page.goto("/");

  await scrollToEnd(page);
  await expect(announcement(page)).toHaveText(LOADING);
  await expect(loading(page)).toBeInViewport();
  await scrollToStart(page);
  await expect(cards(page).first()).toBeInViewport();
  await scrollToEnd(page);
  await expect(loading(page)).toBeInViewport();
  release();

  await expect(cards(page)).toHaveCount(50);
  expect(loads.pages).toEqual(["2"]);
});

test("a page opened in the middle goes on with the next one", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(60));
  const loads = watchLoads(page);
  await page.goto("/?page=2");
  await expect(cardTitles(page)).toHaveText(titles(26, 50));

  await scrollToEnd(page);

  await expect(cardTitles(page)).toHaveText(titles(26, 60));
  expect(loads.pages).toEqual(["3"]);
});

test("the last allowed page doesn't say that these are all", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(10_100));
  await page.goto("/?page=399");
  await expect(cards(page)).toHaveCount(25);

  await scrollToEnd(page);

  await expect(cards(page)).toHaveCount(50);
  await expect(announcement(page)).toHaveText("Добавени са 25 събития.");
  await expect(loading(page)).toHaveCount(0);
  await expect(page.getByText(ALL_SHOWN)).toHaveCount(0);
});

test.describe("on a very tall screen", () => {
  test.use({ viewport: { width: 390, height: 20_000 } });

  test("loading goes on while the end stays in range", async ({
    app,
    page,
  }) => {
    app.database.answerWithRows(cardRows(80));
    const loads = watchLoads(page);
    await page.goto("/");

    await expect(cards(page)).toHaveCount(80);

    expect(loads.pages).toEqual(["2", "3", "4"]);
    expect(loads.most).toBe(1);
  });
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

test("an error answer from the server is a failed load", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(60));
  await page.goto("/");
  app.database.answerWith((_request, response) => {
    response.statusCode = 500;
    response.end("{}");
  });

  await scrollToEnd(page);

  await expect(tryAgain(page)).toBeVisible();
  await expect(cards(page)).toHaveCount(25);
});

test("no answer within 10 seconds is a failed load", async ({ app, page }) => {
  app.database.answerWithRows(cardRows(60));
  await page.clock.install();
  await holdLoads(page);
  await page.goto("/");
  await scrollToEnd(page);
  await expect(announcement(page)).toHaveText(LOADING);

  await page.clock.fastForward(5_000);
  await expect(announcement(page)).toHaveText(LOADING);
  await page.clock.fastForward(5_000);

  await expect(tryAgain(page)).toBeVisible();
  await expect(cards(page)).toHaveCount(25);
});

test("one live region announces loading, new events, failure and the end", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(51));
  const release = await holdLoads(page);
  await page.goto("/");
  await expect(loading(page)).toHaveCount(1);
  await expect(announcement(page)).toBeEmpty();
  // Screen readers follow the element they found first, so it must stay.
  const region = (await announcement(page).elementHandle())!;

  await scrollToEnd(page);
  await expect(announcement(page)).toHaveText(LOADING);
  release();
  await expect(announcement(page)).toHaveText("Добавени са 25 събития.");

  await page.unroute(LOADS);
  const reconnect = await loseConnection(page);
  await scrollToEnd(page);
  await expect(announcement(page)).toHaveText(FAILED);

  await reconnect();
  await tryAgain(page).tap();
  await expect(announcement(page)).toHaveText(
    `Добавено е 1 събитие. ${ALL_SHOWN}`,
  );
  expect(await region.textContent()).toBe(`Добавено е 1 събитие. ${ALL_SHOWN}`);
});

test("trying again from the keyboard keeps the place in the list", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(30));
  const reconnect = await loseConnection(page);
  await page.goto("/");
  await scrollToEnd(page);
  await expect(tryAgain(page)).toBeVisible();
  await reconnect();

  await tryAgain(page).focus();
  await page.keyboard.press("Enter");

  // The new cards follow the card that has the focus.
  const lastShown = page.getByRole("listitem").nth(24);
  await expect(lastShown).toBeFocused();
  await expect(cards(page)).toHaveCount(30);
  await expect(lastShown).toBeFocused();
});

for (const width of [320, 390]) {
  test.describe(`on a screen ${width} pixels wide`, () => {
    test.use({ viewport: { width, height: 844 } });

    test("nothing scrolls sideways", async ({ app, page }) => {
      const [first, ...others] = cardRows(60);
      const title = "Непротивоконституционствувателствувайте".repeat(3);
      app.database.answerWithRows([{ ...first, title }, ...others]);
      const contentWidth = () =>
        page.evaluate("document.documentElement.scrollWidth");
      const reconnect = await loseConnection(page);
      await page.goto("/");
      await expect(loading(page)).toHaveCount(1);
      expect(await contentWidth()).toBe(width);

      await scrollToEnd(page);
      await expect(tryAgain(page)).toBeVisible();
      expect(await contentWidth()).toBe(width);

      await reconnect();
      await tryAgain(page).tap();
      await expect(cards(page)).toHaveCount(50);
      expect(await contentWidth()).toBe(width);
    });
  });
}

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("a link leads to the next page", async ({ app, page }) => {
    app.database.answerWithRows(cardRows(30));
    await page.goto("/");
    await expect(cards(page)).toHaveCount(25);
    await expect(page.getByText(LOADING)).toHaveCount(0);
    await expect(announcement(page)).toBeEmpty();

    await page.getByRole("link", { name: MORE }).tap();

    await expect(page).toHaveURL(/\/\?page=2$/);
    await expect(cardTitles(page)).toHaveText(titles(26, 30));
  });
});
