import type { Page } from "@playwright/test";

import { type App, cardRows, eventRow, expect, test } from "./app-test";

const TO_LIST = "Към всички събития";
const TO_LIST_START = "Към началото на списъка";
const ALL_SHOWN = "Това са всички събития.";
const LOADING = "Зареждат се още събития…";
const TRY_AGAIN = "Опитайте отново";

const OUTDATED = "Списъкът може да е остарял.";
const REFRESHED = "Списъкът е обновен.";
const REFRESHING = "Зарежда се…";

const LOADS = /\/upcoming-events\?/;
/** How the browser asks for a new list without opening the page again. */
const REFRESHES = /\/_(root)?\.data(\?|$)/;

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

/** Two drawn frames, by which time the page has asked for what it wants. */
const settle = (page: Page) =>
  page.evaluate(`new Promise((done) =>
    requestAnimationFrame(() => requestAnimationFrame(done)))`);

/** Keeps requests waiting until the returned function lets them go on or fail. */
async function hold(page: Page, address: RegExp) {
  let release: (end: "continue" | "abort") => void = () => {};
  const released = new Promise<"continue" | "abort">(
    (resolve) => (release = resolve),
  );
  await page.route(address, async (route) => {
    await route[await released]();
  });
  return release;
}

function countRefreshes(page: Page) {
  const refreshes = { count: 0 };
  page.on("request", (request) => {
    if (REFRESHES.test(request.url())) refreshes.count++;
  });
  return refreshes;
}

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

test("the site's name opens the list from its start", async ({ app, page }) => {
  await openList(app, page, { count: 60, shown: 50 });
  await openEvent(page, 40);

  await page.getByRole("link", { name: "Детски събития в София" }).tap();

  await expect(pageTitle(page)).toHaveText("Детски събития в София");
  await expect(cards(page)).toHaveCount(25);
  await expect.poll(() => scriptsRun(page)).toBe(true);
  await settle(page);
  expect(await scrollPlace(page)).toBe(0);
});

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

test("a list left open overnight is refreshed on return", async ({
  app,
  page,
}) => {
  await page.clock.install();
  await openList(app, page, { count: 80, shown: 50 });
  await page.clock.fastForward("12:00:00");
  app.database.answerWithRows(cardRows(80).slice(1));
  app.database.calls.length = 0;
  await expect(refreshRegion(page)).toBeEmpty();

  await comeBack(page);

  await expect(cardTitles(page)).toHaveText(titles(2, 26));
  await expect(cardLink(page, 2)).toBeInViewport();
  await expect(refreshRegion(page)).toHaveText(REFRESHED);
  await expect(notice(page)).toHaveCount(0);
  await settle(page);
  expect(app.database.calls).toHaveLength(1);

  await scrollToEnd(page);
  await expect(cardTitles(page)).toHaveText(titles(2, 51));
  const [first, next] = app.database.calls;
  expect(next.body.as_of).toBe(first.body.as_of);
});

for (const [sign, dispatch] of [
  [
    "the page is visible again",
    'document.dispatchEvent(new Event("visibilitychange"))',
  ],
  [
    "the browser takes the page out of its cache",
    'dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }))',
  ],
  ["the window has the focus again", 'dispatchEvent(new Event("focus"))'],
]) {
  test(`an old list is refreshed when ${sign}`, async ({ app, page }) => {
    await page.clock.install();
    await openList(app, page, { count: 3, shown: 3 });
    await expect.poll(() => scriptsRun(page)).toBe(true);
    await page.clock.fastForward("02:00:00");
    app.database.answerWithRows(cardRows(2));

    await page.evaluate(dispatch);

    await expect(cardTitles(page)).toHaveText(titles(1, 2));
  });
}

test("a short absence loads nothing and keeps the place", async ({
  app,
  page,
}) => {
  await page.clock.install();
  await openList(app, page, { count: 80, shown: 50 });
  await cardLink(page, 40).scrollIntoViewIfNeeded();
  const place = await scrollPlace(page);
  const refreshes = countRefreshes(page);
  await page.clock.fastForward("10:00");

  await comeBack(page);
  await settle(page);

  expect(refreshes.count).toBe(0);
  await expect(cards(page)).toHaveCount(50);
  expect(await scrollPlace(page)).toBe(place);
});

test("an old list that nobody returns to is not refreshed", async ({
  app,
  page,
}) => {
  await page.clock.install();
  await openList(app, page, { count: 3, shown: 3 });
  await expect.poll(() => scriptsRun(page)).toBe(true);
  const refreshes = countRefreshes(page);

  await page.clock.fastForward("12:00:00");
  // Going away is reported by the same event as coming back.
  await page.evaluate(`
    Object.defineProperty(document, "visibilityState", {
      configurable: true, value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  `);
  await page.clock.fastForward("12:00:00");
  await settle(page);
  expect(refreshes.count).toBe(0);

  await page.evaluate(`
    delete document.visibilityState;
    document.dispatchEvent(new Event("visibilitychange"));
  `);
  await expect(refreshRegion(page)).toHaveText(REFRESHED);
  expect(refreshes.count).toBe(1);
});

test("returning again during a refresh doesn't start another", async ({
  app,
  page,
}) => {
  await page.clock.install();
  await openList(app, page, { count: 3, shown: 3 });
  await expect.poll(() => scriptsRun(page)).toBe(true);
  await page.clock.fastForward("02:00:00");
  const refreshes = countRefreshes(page);
  const release = await hold(page, REFRESHES);

  await comeBack(page);
  await expect.poll(() => refreshes.count).toBe(1);
  await comeBack(page);
  await settle(page);
  // The old cards stay until the new ones are there.
  await expect(cards(page)).toHaveCount(3);
  release("continue");

  await expect(refreshRegion(page)).toHaveText(REFRESHED);
  expect(refreshes.count).toBe(1);
});

test("an old page that the browser opens from its own copy is refreshed once", async ({
  app,
  page,
}) => {
  // For the page, the list was made two hours ago as soon as it opens. A new
  // one looks just as old to it, as on a phone whose clock is ahead.
  await page.clock.install({ time: Date.now() + 2 * 60 * 60 * 1000 });
  const refreshes = countRefreshes(page);
  await openList(app, page, { count: 3, shown: 3 });

  await expect(refreshRegion(page)).toHaveText(REFRESHED);
  await settle(page);

  expect(refreshes.count).toBe(1);
});

test("a new list replaces the old one while more cards are loading", async ({
  app,
  page,
}) => {
  await page.clock.install();
  await openList(app, page, { count: 60, shown: 25 });
  const release = await hold(page, LOADS);
  await scrollToEnd(page);
  await expect(page.getByRole("status")).toHaveText(LOADING);
  app.database.answerWithRows(cardRows(60).slice(1));
  // Only the moment jumps ahead: a load that is held would run out of time.
  await page.clock.setSystemTime(Date.now() + 2 * 60 * 60 * 1000);

  await comeBack(page);

  await expect(refreshRegion(page)).toHaveText(REFRESHED);
  await expect(cardLink(page, 2)).toBeInViewport();
  release("continue");
  await settle(page);
  await expect(cardTitles(page)).toHaveText(titles(2, 26));
  await scrollToEnd(page);
  await expect(cardTitles(page)).toHaveText(titles(2, 51));
});

test("an old list behind an event is replaced by a new one from the start", async ({
  app,
  page,
}) => {
  await page.clock.install();
  await openList(app, page, { count: 60, shown: 50 });
  await openEvent(page, 40);
  await page.clock.fastForward("02:00:00");
  app.database.answerWithRows(cardRows(60).slice(1));
  newCalls(app);

  await page.goBack();

  await expect(cardTitles(page)).toHaveText(titles(2, 26));
  await expect(cardLink(page, 2)).toBeInViewport();
  await expect(refreshRegion(page)).toHaveText(REFRESHED);
  expect(newCalls(app)).toEqual(["upcoming_event_cards"]);
});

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

test("an old list behind an event stays when it can't be refreshed", async ({
  app,
  page,
}) => {
  await page.clock.install();
  await openList(app, page, { count: 60, shown: 50 });
  await openEvent(page, 40);
  await page.clock.fastForward("02:00:00");
  await page.context().setOffline(true);
  const refreshes = countRefreshes(page);

  await page.goBack();

  await expect(notice(page)).toBeInViewport({ ratio: 1 });
  await expect(refreshRegion(page)).toHaveText(OUTDATED);
  await expect(cardTitles(page)).toHaveText(titles(1, 50));
  await expect(cardLink(page, 40)).toBeFocused();
  await expect(cardLink(page, 40)).toBeInViewport();
  await settle(page);
  expect(refreshes.count).toBe(1);
});

test("an error answer is a failed refresh", async ({ app, page }) => {
  await page.clock.install();
  await openList(app, page, { count: 3, shown: 3 });
  await expect.poll(() => scriptsRun(page)).toBe(true);
  await page.clock.fastForward("02:00:00");
  app.database.answerWith((_request, response) => {
    response.statusCode = 500;
    response.end("{}");
  });

  await comeBack(page);

  await expect(notice(page)).toBeVisible();
  await expect(cards(page)).toHaveCount(3);
});

test("no answer within 10 seconds is a failed refresh", async ({
  app,
  page,
}) => {
  await page.clock.install();
  await openList(app, page, { count: 80, shown: 50 });
  await page.clock.fastForward("02:00:00");
  const refreshes = countRefreshes(page);
  const release = await hold(page, REFRESHES);
  await comeBack(page);
  await expect.poll(() => refreshes.count).toBe(1);

  await page.clock.fastForward(5_000);
  await settle(page);
  await expect(notice(page)).toHaveCount(0);
  // Reading on is possible all the time, and the place is the one reached.
  await cardLink(page, 20).scrollIntoViewIfNeeded();
  const place = await scrollPlace(page);
  await page.clock.fastForward(5_000);

  await expect(notice(page)).toBeVisible();
  await expect(cards(page)).toHaveCount(50);
  expect(await scrollPlace(page)).toBe(place);

  // An answer that comes too late changes nothing.
  const answered = page.waitForResponse(REFRESHES);
  release("continue");
  await answered;
  await settle(page);
  await expect(cards(page)).toHaveCount(50);
  await expect(notice(page)).toBeVisible();
});

test("trying again says that it loads, fails aloud, and works in the end", async ({
  app,
  page,
}) => {
  await page.clock.install();
  await openList(app, page, { count: 80, shown: 50 });
  await page.clock.fastForward("02:00:00");
  app.database.answerWithRows(cardRows(80).slice(1));
  await page.route(REFRESHES, (route) => route.abort());
  await comeBack(page);
  await expect(refreshRegion(page)).toHaveText(OUTDATED);
  await page.unroute(REFRESHES);
  // Screen readers follow the element they found first, and speak what is added.
  const region = (await refreshRegion(page).elementHandle())!;
  await page.evaluate(`
    const region = document.querySelector("[role=log]");
    window.heard = [];
    new MutationObserver((changes) => {
      if (changes.some((c) => c.addedNodes.length) && region.textContent) {
        heard.push(region.textContent);
      }
    }).observe(region, { childList: true, subtree: true });
  `);

  const release = await hold(page, REFRESHES);
  await tryAgain(page).focus();
  const place = await scrollPlace(page);
  await page.keyboard.press("Enter");
  await expect(refreshRegion(page)).toHaveText(REFRESHING);
  await expect(
    page.getByRole("paragraph").filter({ hasText: REFRESHING }),
  ).toBeInViewport({ ratio: 1 });
  await expect(tryAgain(page)).toBeFocused();
  release("abort");

  await expect(notice(page)).toBeVisible();
  await expect(refreshRegion(page)).toHaveText(OUTDATED);
  await expect(tryAgain(page)).toBeFocused();
  await expect(cards(page)).toHaveCount(50);
  expect(await scrollPlace(page)).toBe(place);

  await page.unroute(REFRESHES);
  await page.keyboard.press("Enter");

  await expect(cardTitles(page)).toHaveText(titles(2, 26));
  await expect(cardLink(page, 2)).toBeInViewport();
  await expect(notice(page)).toHaveCount(0);
  await expect(tryAgain(page)).toHaveCount(0);
  await expect(refreshRegion(page)).toHaveText(REFRESHED);
  await expect(
    page.getByRole("heading", { name: "Предстоящи събития" }),
  ).toBeFocused();
  expect(await region.textContent()).toBe(REFRESHED);
  const heard = (await page.evaluate("window.heard")) as string[];
  expect(heard.slice(0, 2)).toEqual([REFRESHING, OUTDATED]);
  expect(heard.at(-1)).toBe(REFRESHED);
});

for (const width of [320, 390]) {
  test.describe(`the notice on a screen ${width} pixels wide`, () => {
    test.use({ viewport: { width, height: 600 } });

    test("fits, and hides neither the focus nor the loading bar", async ({
      app,
      page,
    }) => {
      await page.clock.install();
      await openList(app, page, { count: 25, shown: 25 });
      await expect.poll(() => scriptsRun(page)).toBe(true);
      await page.clock.fastForward("02:00:00");
      await page.route(REFRESHES, (route) => route.abort());
      await comeBack(page);
      await expect(tryAgain(page)).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(
        width,
      );

      const text = (await notice(page).boundingBox())!;
      // Past the link to the form, the filter panel and three shortcuts.
      for (let stop = 1; stop <= 5; stop++) await page.keyboard.press("Tab");
      for (let number = 1; number <= 8; number++) {
        await page.keyboard.press("Tab");
        await expect(cardLink(page, number)).toBeFocused();
        const { y, height } = (await cardLink(page, number).boundingBox())!;
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y + height).toBeLessThan(text.y);
      }

      await hold(page, /\/events\//);
      await page.keyboard.press("Enter");
      const bar = page.getByText(REFRESHING);
      await expect(bar).toBeVisible();
      const { y, height } = (await bar.boundingBox())!;
      expect(y + height).toBeLessThan(text.y);
    });
  });
}

for (const [what, spoil] of [
  [
    "can't be read",
    (page: Page) =>
      page.evaluate(`
        for (const key of Object.keys(sessionStorage)) {
          if (key.startsWith("event-list:")) sessionStorage.setItem(key, "{");
        }
      `),
  ],
  ["is outdated", (page: Page) => page.clock.fastForward("02:00:00")],
] as const) {
  test(`when the kept list ${what}, the new one starts at its top`, async ({
    app,
    page,
  }) => {
    await page.clock.install();
    await openList(app, page, { count: 60, shown: 50 });
    // Far down, where React Router alone would return to.
    await openEvent(page, 40);
    await spoil(page);

    await page.goBack();

    await expect(cardTitles(page)).toHaveText(titles(1, 25));
    await expect(cardLink(page, 1)).toBeInViewport();
  });
}

test("a list that can't be kept any more leaves no earlier one behind", async ({
  app,
  page,
}) => {
  // Storage that is full once the list has more than its first 25 cards.
  await page.addInitScript(`
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (value.includes("Събитие 26")) {
        throw new DOMException("Full.", "QuotaExceededError");
      }
      setItem.call(this, key, value);
    };
  `);
  await openList(app, page, { count: 60, shown: 50 });
  await openEvent(page, 40);
  newCalls(app);

  await page.goBack();

  await expect(cardLink(page, 1)).toBeInViewport();
  await expect(cardTitles(page)).toHaveText(titles(1, 25));
  expect(newCalls(app)).toEqual(["upcoming_event_cards"]);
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

  test("a failed refresh keeps the cards on the screen", async ({
    app,
    page,
  }) => {
    await page.clock.install();
    await page.addInitScript(`
      Object.defineProperty(window, "sessionStorage", {
        get() { throw new DOMException("${BLOCKED}", "SecurityError"); },
      });
    `);
    await openList(app, page, { count: 80, shown: 50 });
    await page.clock.fastForward("02:00:00");
    await page.context().setOffline(true);

    await comeBack(page);

    await expect(notice(page)).toBeVisible();
    await expect(cardTitles(page)).toHaveText(titles(1, 50));
  });
});
