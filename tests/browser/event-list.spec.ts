import type { Locator, Page, Request } from "@playwright/test";

import { sofiaDay } from "../../app/domain/event-details";
import { formatDay } from "../../app/texts/bg";
import { type App, cardRows, eventRow, expect, test } from "./app-test";

const ALL_SHOWN = "Това са всички събития.";
const LOADING = "Зареждат се още събития…";
const FAILED = "Не успяхме да заредим още събития.";
const TRY_AGAIN = "Опитайте отново";
const MORE = "Още събития";
const OPENING = "Зарежда се…";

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

const pageTitle = (page: Page) => page.getByRole("heading", { level: 1 });
const cardLink = (page: Page, title: string) =>
  page.getByRole("link", { name: title, exact: true });

/** Touches the middle of it, whatever lies on top there. */
async function touch(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await target.boundingBox())!;
  await page.touchscreen.tap(x + width / 2, y + height / 2);
}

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

for (const [part, find] of [
  ["picture", (card: Locator) => card.locator("img")],
  ["title", (card: Locator) => card.getByRole("heading")],
  ["details", (card: Locator) => card.getByRole("paragraph")],
] as const) {
  test(`tapping a card's ${part} opens its event`, async ({ app, page }) => {
    const [, second] = await openList(app, page);

    await touch(page, find(cards(page).nth(1)));

    await expect(pageTitle(page)).toHaveText(second.title);
    await expect(page).toHaveURL(`/events/${second.event_id}`);
  });
}

test("cards of one event on two days open the same page", async ({
  app,
  page,
}) => {
  const [friday] = cardRows(1);
  const saturday = { ...friday, day: "2027-01-09" };
  app.database.answerWithRows([friday, saturday]);
  app.database.answerWithEvents([eventRow(friday)]);

  for (const index of [0, 1]) {
    await page.goto("/");
    await expect(cards(page)).toHaveCount(2);
    await touch(page, cards(page).nth(index));

    await expect(pageTitle(page)).toHaveText(friday.title);
    await expect(page).toHaveURL(`/events/${friday.event_id}`);
  }
});

test("Drawing can't be loaded: the card keeps its size and its details", async ({
  app,
  page,
}) => {
  const rows = cardRows(3);
  app.database.answerWithRows(rows);
  const first = cards(page).first();
  /** Whether the drawing has arrived, once that is known. */
  const arrived = () =>
    first
      .locator("img")
      .evaluate((img: { complete: boolean; naturalWidth: number }) =>
        img.complete ? img.naturalWidth > 0 : null,
      );

  await page.goto("/");
  await expect.poll(arrived).toBe(true);
  const size = await first.boundingBox();

  await page.route("**/*.svg", (route) => route.abort());
  await page.reload();
  await expect.poll(arrived).toBe(false);

  expect(await first.boundingBox()).toEqual(size);
  await expect(first.getByRole("heading")).toHaveText(rows[0].title);
  await expect(first.getByRole("heading")).toBeVisible();
  await expect(first.getByRole("paragraph")).toHaveText(
    "11:00 · 3–7 г. · Център · 8 €",
  );
  await expect(first.getByRole("paragraph")).toBeVisible();

  // What covers the browser's sign for a broken picture belongs to the `img`.
  const underPicture = await page.evaluate(`
    ["img", "h3", "p"].filter((part) => {
      const { x, y, width, height } = document
        .querySelector("article " + part)
        .getBoundingClientRect();
      return document
        .elementsFromPoint(x + width / 2, y + height / 2)
        .some((element) => element.tagName === "IMG");
    })`);
  expect(underPicture).toEqual(["img"]);
});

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

test("an event that wasn't opened from the list leaves the focus alone", async ({
  app,
  page,
}) => {
  const [{ event_id, title }] = await openList(app, page);
  const scriptsRun = page.getByRole("button", { name: "Споделете" });
  await cardLink(page, title).tap();
  await expect(pageTitle(page)).toBeFocused();

  // The browser remembers across a reload how the page was opened.
  await page.reload();
  await expect(scriptsRun).toBeVisible();
  await expect(pageTitle(page)).not.toBeFocused();

  await page.goto(`/events/${event_id}`);
  await expect(scriptsRun).toBeVisible();
  await expect(pageTitle(page)).not.toBeFocused();
});

test("the keyboard focus is shown around the whole card", async ({
  app,
  page,
}) => {
  await openList(app, page);
  const card = cards(page).first();
  await expect(card).toHaveCSS("outline-style", "none");

  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");

  await expect(cardLink(page, "Събитие 1")).toBeFocused();
  await expect(card).toHaveCSS("outline-style", "solid");
});

test("a bar says that an event is loading, and moves nothing", async ({
  app,
  page,
}) => {
  const [{ title }] = await openList(app, page);
  const region = page.locator("[aria-live=polite]:not([role])");
  await expect(region).toBeEmpty();
  // Screen readers follow the element they found first, so it must stay.
  const sameRegion = (await region.elementHandle())!;
  const place = await cards(page).first().boundingBox();
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/events\//, async (route) => {
    await released;
    await route.continue();
  });

  await cardLink(page, title).tap();

  await expect(region).toHaveText(OPENING);
  await expect(page.getByText(OPENING)).toBeVisible();
  await expect(page.getByText(OPENING)).toBeInViewport();
  expect(await cards(page).first().boundingBox()).toEqual(place);

  release();
  await expect(pageTitle(page)).toHaveText(title);
  await expect(region).toBeEmpty();
  expect(
    await region.evaluate((element, first) => element === first, sameRegion),
  ).toBe(true);
});

test("the loading bar is hidden at first, so a quick page doesn't flash it", async ({
  app,
  page,
}) => {
  const [{ title }] = await openList(app, page);
  await page.evaluate(`
    new MutationObserver((changes) => {
      for (const node of changes.flatMap((c) => [...c.addedNodes])) {
        if (node.textContent === "${OPENING}" && node instanceof Element) {
          window.atFirst ??= getComputedStyle(node).visibility;
        }
      }
    }).observe(document.body, { childList: true, subtree: true })
  `);

  await cardLink(page, title).tap();

  await expect(pageTitle(page)).toHaveText(title);
  expect(await page.evaluate("window.atFirst")).toBe("hidden");
});

test("a card whose event is gone leads to the not-found page", async ({
  app,
  page,
}) => {
  const [{ title }] = await openList(app, page);
  app.database.answerWithEvents([]);

  await cardLink(page, title).tap();

  await expect(pageTitle(page)).toHaveText("Страницата не е намерена");
  await expect(page).toHaveTitle(/^Страницата не е намерена/);
  await expect(pageTitle(page)).toBeFocused();
});

for (const [what, address] of [
  ["an event that is gone", `/events/${cardRows(1)[0].event_id}`],
  ["an unknown address", "/nyama-takava"],
]) {
  test(`the error page of ${what} takes no focus when opened directly`, async ({
    page,
  }) => {
    const open = [() => page.goto(address), () => page.reload()];
    for (const openDirectly of open) {
      await openDirectly();

      await expect(pageTitle(page)).toHaveText("Страницата не е намерена");
      await waitForReact(page, pageTitle(page));
      // Two drawn frames, by which time the focus would have moved.
      await scrollToStart(page);
      expect(await page.evaluate("document.activeElement.tagName")).toBe(
        "BODY",
      );
    }
  });
}

test("an event that can't be loaded gives the error page", async ({
  app,
  page,
}) => {
  const [{ title }] = await openList(app, page);
  await page.route(/\/events\/[^/]+\.data/, (route) => route.abort());

  await cardLink(page, title).tap();

  await expect(pageTitle(page)).toHaveText("Нещо се обърка");
  await expect(page).toHaveTitle(/^Нещо се обърка/);
  await expect(pageTitle(page)).toBeFocused();
});

test("a list that can't be loaded on the way back gives the error page", async ({
  app,
  page,
}) => {
  const [{ title }] = await openList(app, page);
  await cardLink(page, title).tap();
  await expect(pageTitle(page)).toHaveText(title);
  app.database.answerWith((_request, response) => {
    response.statusCode = 500;
    response.end("{}");
  });

  // The browser keeps the list, and asks the server only when it has none.
  await page.evaluate("sessionStorage.clear()");

  await page.goBack();

  await expect(pageTitle(page)).toHaveText("Нещо се обърка");
  await expect(page).toHaveTitle(/^Нещо се обърка/);
  await expect(pageTitle(page)).toBeFocused();
});

const days = (page: Page) => page.getByRole("region");
const colours = (page: Page, tag: "section" | "article") =>
  page.evaluate<string[]>(
    `[...document.querySelectorAll("${tag}")].map(
      (element) => getComputedStyle(element).backgroundColor,
    )`,
  );
/** The first of each pair of neighbours with the same colour. */
const repeated = (all: string[]) =>
  all.filter((colour, i) => colour === all[i + 1]);

test("Day full of theatre: no card has the colour of the one before it", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(4));
  await page.goto("/");
  await expect(cards(page)).toHaveCount(4);

  expect(repeated(await colours(page, "article"))).toEqual([]);
});

test("neighbouring days have different backgrounds, also in the second list", async ({
  app,
  page,
}) => {
  // The third day is in both lists.
  const dates = ["08", "09", "10", "10", "11", "12"];
  app.database.answerWithRows(
    cardRows(6).map((card, i) => ({
      ...card,
      day: `2027-01-${dates[i]}`,
      is_match: i < 3,
    })),
  );
  await page.goto("/?area=bankya");
  await expect(days(page)).toHaveCount(6);

  const all = await colours(page, "section");
  expect(repeated(all)).toEqual([]);
  expect(new Set(all).size).toBe(3);
});

test("More cards on the same day: what is shown keeps its colours", async ({
  app,
  page,
}) => {
  // The first 30 are on one day, so the second load adds to it.
  await openList(app, page, 60);
  const firstDay = await colours(page, "section");
  const firstCards = await colours(page, "article");
  expect(repeated(firstCards)).toEqual([]);

  await scrollToEnd(page);
  await expect(cards(page)).toHaveCount(50);
  await expect(days(page)).toHaveCount(2);
  const allDays = await colours(page, "section");
  const allCards = await colours(page, "article");
  expect(allDays.slice(0, 1)).toEqual(firstDay);
  expect(allCards.slice(0, 25)).toEqual(firstCards);

  await cardLink(page, "Събитие 40").tap();
  await expect(pageTitle(page)).toHaveText("Събитие 40");
  await page.goBack();
  await expect(cards(page)).toHaveCount(50);
  expect(await colours(page, "section")).toEqual(allDays);
  expect(await colours(page, "article")).toEqual(allCards);
});

const places = async (page: Page) =>
  Promise.all(
    (await cards(page).all()).map(async (card) => (await card.boundingBox())!),
  );

test("Phone: each card has a row of its own", async ({ app, page }) => {
  app.database.answerWithRows(cardRows(4));
  await page.goto("/");
  await expect(cards(page)).toHaveCount(4);

  const boxes = await places(page);
  for (const [i, { x, y }] of boxes.slice(1).entries()) {
    expect(x).toBe(boxes[0].x);
    expect(y).toBeGreaterThan(boxes[i].y + boxes[i].height);
  }
});

test.describe("on a desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("Desktop: three cards in a row, and the fourth below them", async ({
    app,
    page,
  }) => {
    app.database.answerWithRows(cardRows(4));
    await page.goto("/");
    await expect(cardTitles(page)).toHaveText(titles(1, 4));

    const [first, second, third, fourth] = await places(page);
    expect([second.y, third.y]).toEqual([first.y, first.y]);
    expect(second.x).toBeGreaterThan(first.x + first.width);
    expect(third.x).toBeGreaterThan(second.x + second.width);
    expect(fourth.x).toBe(first.x);
    expect(fourth.y).toBeGreaterThan(first.y + first.height);
  });

  test("the calendar page stays in view while its day scrolls", async ({
    app,
    page,
  }) => {
    await openList(app, page, 40);
    await scrollToEnd(page);
    await expect(cards(page)).toHaveCount(40);
    const nextDay = days(page).nth(1);
    const calendarPage = days(page).first().locator("h2");

    await scroll(page, "1500");
    const { y: top } = (await calendarPage.boundingBox())!;
    // Room for the bar that says that a page is loading.
    expect(top).toBeGreaterThan(40);
    expect(top).toBeLessThan(100);

    // The end of the day takes it along, before the next one.
    await nextDay.evaluate((day: { scrollIntoView(): void }) =>
      day.scrollIntoView(),
    );
    const { y, height } = (await calendarPage.boundingBox())!;
    expect(y + height).toBeLessThan((await nextDay.boundingBox())!.y);
  });
});

test.describe("on a narrow phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("Long title on a narrow phone: it breaks inside the card", async ({
    app,
    page,
  }) => {
    const title = "Непротивоконституционствувателствувайте".repeat(3);
    app.database.answerWithRows(cardRows(1).map((row) => ({ ...row, title })));
    await page.goto("/");

    const card = (await cards(page).boundingBox())!;
    const text = (await cardLink(page, title).boundingBox())!;
    expect(text.x).toBeGreaterThan(card.x);
    expect(text.x + text.width).toBeLessThan(card.x + card.width);
    expect(text.height).toBeGreaterThan(60);
    expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(
      320,
    );
  });
});

for (const width of [320, 390]) {
  test.describe(`on a screen ${width} pixels wide`, () => {
    test.use({ viewport: { width, height: 844 } });

    test("nothing scrolls sideways", async ({ app, page }) => {
      const [first, ...others] = cardRows(60);
      const title = "Непротивоконституционствувателствувайте".repeat(3);
      app.database.answerWithRows([
        { ...first, title, unchecked_since: "2026-12-19T03:17:00Z" },
        ...others,
      ]);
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


test.describe("calendar page of a day", () => {
  const asOf = new Date().toISOString();
  const thisYear = Number(sofiaDay(asOf).slice(0, 4));
  /** With the longest weekday, the longest month and a year. */
  const longest = [20, 21, 22, 23, 24, 25, 26]
    .map((date) => `${thisYear + 1}-09-${date}`)
    .find((day) => new Date(day).getUTCDay() === 1)!;
  const days = [`${thisYear}-12-25`, longest];
  const headings = (page: Page) => page.locator("section > h2");

  test.beforeEach(async ({ app, page }) => {
    app.database.answerWithRows(
      cardRows(2).map((card, i) => ({ ...card, day: days[i] })),
    );
    await page.goto("/");
    await expect(headings(page)).toHaveCount(2);
  });

  test("is read as one heading, also as the name of its day", async ({
    page,
  }) => {
    const devtools = await page.context().newCDPSession(page);
    // What the browser itself tells a screen reader.
    const { nodes } = await devtools.send("Accessibility.getFullAXTree");
    const named = (role: string) =>
      nodes
        .filter((node) => node.role?.value === role)
        .map((node) => node.name?.value);
    const read = days.map((day) => formatDay(day, asOf));

    expect(read[1]).toMatch(/^Понеделник, \d+ септември \d{4} г\.$/);
    expect(named("heading")).toEqual(expect.arrayContaining(read));
    expect(named("region")).toEqual(read);
  });

  for (const screen of [320, 1280]) {
    test(`holds its texts with letters further apart on a screen of ${screen}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: screen, height: 844 });
      // As much as WCAG 1.4.12 names.
      await page.addStyleTag({
        content: "* { letter-spacing: 0.12em; word-spacing: 0.16em }",
      });
      await page.evaluate("document.fonts.ready");

      const overflowing = await page.evaluate(`
        [...document.querySelectorAll("section > h2, section > h2 > span")]
          .filter((part) => part.scrollWidth > part.clientWidth)
          .map((part) => part.textContent)`);
      expect(overflowing).toEqual([]);
      expect(
        await page.evaluate("document.documentElement.scrollWidth"),
      ).toBe(screen);
    });
  }

  for (const [screen, width, height] of [
    [320, 104, 138],
    [390, 104, 138],
    [1280, 136, 176],
  ]) {
    test(`has the same size with the longest texts on a screen of ${screen}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: screen, height: 844 });
      await page.evaluate("document.fonts.ready");

      // The width of the texts themselves, not of their lines.
      const [short, long] = await page.evaluate<
        { width: number; height: number; widestText: number; comma: number }[]
      >(`[...document.querySelectorAll("section > h2")].map((heading) => ({
        width: heading.offsetWidth,
        height: heading.offsetHeight,
        widestText: Math.max(...[...heading.children].map((part) => {
          const text = document.createRange();
          text.selectNodeContents(part);
          return text.getBoundingClientRect().width;
        })),
        comma: heading.querySelector("span > span").getBoundingClientRect().width,
      }))`);

      expect(short.width).toBe(width);
      expect(long.width).toBe(width);
      expect(short.height).toBe(height);
      expect(long.height).toBe(height);
      // It is there only for screen readers.
      expect(long.comma).toBe(0);
      expect(long.widestText).toBeLessThanOrEqual(width - 8);
      expect(
        await page.evaluate("document.documentElement.scrollWidth"),
      ).toBe(screen);
    });
  }
});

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

  test("a card opens its event", async ({ app, page }) => {
    const [row] = cardRows(1);
    app.database.answerWithRows([row]);
    app.database.answerWithEvents([eventRow(row)]);
    await page.goto("/");

    await touch(page, cards(page));

    await expect(pageTitle(page)).toHaveText(row.title);
  });
});
