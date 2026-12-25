import type { Locator, Page } from "@playwright/test";

import { cardRows, eventRow, expect, test } from "./app-test";

const EVERYTHING =
  "day=1&day=2&day=3&day=4&day=5&day=6&day=7&time=morning&time=afternoon&time=evening&age=12&category=theatre&category=workshop&category=concert&category=museum&category=festival&category=sport&category=other&area=krasna-polyana&price=free";

const panel = (page: Page) => page.getByRole("group").filter({
  has: page.getByText("Филтри", { exact: true }),
}).first();
const openPanel = (page: Page) =>
  page.getByText("Филтри", { exact: true }).click();
const box = (page: Page, name: string) => page.getByRole("checkbox", { name });
const list = (page: Page, name: string) => page.getByRole("combobox", { name });
const apply = (page: Page) =>
  page.getByRole("button", { name: "Покажете събитията" });

/** The tests' types know no browser elements. */
const sizes = (element: unknown) => {
  const { scrollWidth, clientWidth } = element as Record<string, number>;
  return { scrollWidth, clientWidth };
};

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the button opens the filtered list, and its next part keeps the filters", async ({
    app,
    page,
  }) => {
    app.database.answerWithRows(cardRows(30));
    await page.goto("/");

    await openPanel(page);
    await box(page, "Събота").check();
    await list(page, "Възраст на детето").selectOption("5 г.");
    await apply(page).click();

    await expect(page.getByText("Избрани филтри: събота, дете на 5 г.")).toBeVisible();
    await expect(box(page, "Събота")).toBeHidden();
    await page.getByRole("link", { name: "Още събития" }).click();
    await expect(page.getByRole("article")).toHaveCount(5);
    expect(app.database.calls.slice(1).map((call) => call.body)).toEqual(
      [0, 25].map((offset) =>
        expect.objectContaining({
          page_offset: offset,
          on_weekdays: [6],
          for_age: 5,
        }),
      ),
    );
  });
});

test("filters can be chosen with a keyboard", async ({ app, page }) => {
  app.database.answerWithRows(cardRows(1));
  await page.goto("/");

  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(box(page, "Понеделник")).toBeFocused();
  await page.keyboard.press("Space");
  await list(page, "Цена").focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await expect(apply(page)).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(
    page.getByText("Избрани филтри: понеделник, безплатно"),
  ).toBeVisible();
});

test("what is chosen before the scripts run stays chosen", async ({
  app,
  page,
}) => {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    (address) => address.origin === new URL(app.siteUrl).origin,
    async (route) => {
      if (route.request().resourceType() === "script") await released;
      await route.continue();
    },
  );
  app.database.answerWithRows(cardRows(30));
  await page.goto("/", { waitUntil: "commit" });
  await openPanel(page);
  await box(page, "Събота").check();
  await list(page, "Възраст на детето").selectOption("5 г.");
  await list(page, "Район").selectOption("Лозенец");
  await expect(page.getByRole("link", { name: "Още събития" })).toHaveCount(1);

  release();

  // The link goes away once React has taken over.
  await expect(page.getByRole("link", { name: "Още събития" })).toHaveCount(0);
  await expect(box(page, "Събота")).toBeChecked();
  await expect(list(page, "Възраст на детето")).toHaveValue("5");
  await expect(list(page, "Район")).toHaveValue("lozenets");
});

for (const width of [320, 390]) {
  test(`everything chosen fits a screen ${width} pixels wide`, async ({
    app,
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 });
    app.database.answerWithRows(cardRows(1));
    await page.goto(`/?${EVERYTHING}`);
    await openPanel(page);

    expect(
      await page.evaluate("document.documentElement.scrollWidth"),
    ).toBeLessThanOrEqual(width);
    const choices = panel(page).locator("fieldset label, select, button");
    await expect(choices).toHaveCount(17 + 3 + 1);
    for (const choice of await choices.all()) {
      await choice.scrollIntoViewIfNeeded();
      const place = (await choice.boundingBox())!;
      expect(place.x).toBeGreaterThanOrEqual(0);
      expect(place.x + place.width).toBeLessThanOrEqual(width);
      expect(place.height).toBeGreaterThanOrEqual(44);
      // Its text isn't cut off.
      const { scrollWidth, clientWidth } = await choice.evaluate(sizes);
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    }
  });
}

test("a chosen option has a tick, not only a colour", async ({ app, page }) => {
  app.database.answerWithRows(cardRows(1));
  await page.goto("/");
  await openPanel(page);

  await page.getByText("Събота", { exact: true }).tap();

  const chosen = box(page, "Събота");
  await expect(chosen).toBeChecked();
  // The browser's own box, which draws the tick.
  await expect(chosen).toHaveCSS("appearance", "auto");
  await expect(chosen).toHaveCSS("opacity", "1");
  expect((await chosen.boundingBox())!.width).toBeGreaterThanOrEqual(16);
});

/** What screen readers hear about a new list. */
const news = (page: Page) => page.getByRole("log");
const NEW_LIST = "Списъкът е обновен.";
const cards = (page: Page) => page.getByRole("article");
const scrollToEnd = (page: Page) =>
  page.evaluate("scrollTo(0, document.body.scrollHeight)");
const scrollPlace = (page: Page) => page.evaluate("scrollY");

/** Until React has taken over, the list has a link to its next page. */
const waitForScripts = (page: Page) =>
  expect(page.getByRole("link", { name: "Още събития" })).toHaveCount(0);

async function chooseSaturday(page: Page) {
  await openPanel(page);
  await box(page, "Събота").check();
  await apply(page).click();
  await expect(page).toHaveURL(/\/\?day=6$/);
}

test("applying gives a short address and a new list from its top", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(30));
  await page.goto("/");
  await waitForScripts(page);
  await page.evaluate("window.samePage = true");
  app.database.answerWithRows(cardRows(28));

  await chooseSaturday(page);

  await expect(page.getByText("Избрани филтри: събота")).toBeVisible();
  await expect(news(page)).toHaveText(NEW_LIST);
  await expect(box(page, "Събота")).toBeHidden();
  await expect(cards(page)).toHaveCount(25);
  expect(await scrollPlace(page)).toBe(0);
  await expect(
    page.getByRole("heading", { name: "Предстоящи събития" }),
  ).toBeFocused();
  expect(await page.evaluate("window.samePage")).toBe(true);
});

test("applying the same choice again also closes the panel", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(26));
  await page.goto("/?day=6");
  await waitForScripts(page);
  await openPanel(page);

  await apply(page).click();

  await expect(news(page)).toHaveText(NEW_LIST);
  await expect(box(page, "Събота")).toBeHidden();
  await expect(page).toHaveURL(/\/\?day=6$/);
});

test("a choice made before gives a new list, not the kept one", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(30));
  await page.goto("/");
  await waitForScripts(page);
  await chooseSaturday(page);
  await expect(news(page)).toHaveText(NEW_LIST);
  await scrollToEnd(page);
  await expect(cards(page)).toHaveCount(30);

  await page.getByRole("link", { name: "Изчистете филтрите" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Избрани филтри")).toHaveCount(0);
  await expect(news(page)).toHaveText(NEW_LIST);
  await expect(cards(page)).toHaveCount(25);
  await openPanel(page);
  await expect(box(page, "Събота")).not.toBeChecked();
  await openPanel(page);

  await chooseSaturday(page);
  await expect(page.getByText("Избрани филтри: събота")).toBeVisible();
  await expect(cards(page)).toHaveCount(25);
  await expect(news(page)).toHaveText(NEW_LIST);
  expect(await scrollPlace(page)).toBe(0);
  const last = app.database.calls.at(-1)!.body;
  expect(last).toMatchObject({ on_weekdays: [6], page_offset: 0 });
});

test("loading more keeps the filters, and the second part comes once", async ({
  app,
  page,
}) => {
  const rows = cardRows(35).map((row, index) => ({
    ...row,
    is_match: index < 30,
  }));
  app.database.answerWithRows(rows);
  await page.goto("/?day=6&age=5");
  await waitForScripts(page);
  const second = page.getByRole("heading", { name: "Може би подходящи" });
  await expect(second).toHaveCount(0);

  await scrollToEnd(page);

  await expect(cards(page)).toHaveCount(35);
  await expect(second).toHaveCount(1);
  const above = await page.evaluate(`(() => {
    const second = [...document.querySelectorAll("h2")]
      .find((heading) => heading.textContent === "Може би подходящи");
    return [...document.querySelectorAll("article")].filter((card) =>
      card.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
    ).length;
  })()`);
  expect(above).toBe(30);
  expect(app.database.calls.map((call) => call.body)).toEqual(
    [0, 25].map((page_offset) =>
      expect.objectContaining({ page_offset, on_weekdays: [6], for_age: 5 }),
    ),
  );
});

test("going back from an event gives the same filtered list and place", async ({
  app,
  page,
}) => {
  const rows = cardRows(30);
  app.database.answerWithRows(rows);
  app.database.answerWithEvents([eventRow(rows[27])]);
  await page.goto("/?day=6");
  await waitForScripts(page);
  await scrollToEnd(page);
  await expect(cards(page)).toHaveCount(30);
  const link = page.getByRole("link", { name: "Събитие 28", exact: true });
  await link.scrollIntoViewIfNeeded();
  const place = await scrollPlace(page);
  await link.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Събитие 28",
  );

  await page.getByRole("link", { name: "Към всички събития" }).click();

  await expect(page).toHaveURL(/\/\?day=6$/);
  await expect(cards(page)).toHaveCount(30);
  await expect(page.getByText("Избрани филтри: събота")).toBeVisible();
  await expect.poll(() => scrollPlace(page)).toBe(place);
});

test("going back gives the earlier choice with its list", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(26));
  await page.goto("/?age=5");
  await waitForScripts(page);
  app.database.answerWithRows(cardRows(2));
  await openPanel(page);
  await list(page, "Възраст на детето").selectOption("Всички");
  await box(page, "Концерт").check();
  await apply(page).click();
  await expect(page).toHaveURL(/\/\?category=concert$/);
  await expect(cards(page)).toHaveCount(2);

  await page.goBack();

  await expect(page).toHaveURL(/\/\?age=5$/);
  await expect(page.getByText("Избрани филтри: дете на 5 г.")).toBeVisible();
  await expect(cards(page)).toHaveCount(25);
  await openPanel(page);
  await expect(list(page, "Възраст на детето")).toHaveValue("5");
  await expect(box(page, "Концерт")).not.toBeChecked();
});

test("an old filtered list is refreshed with its filters", async ({
  app,
  page,
}) => {
  await page.clock.install();
  app.database.answerWithRows(cardRows(26));
  await page.goto("/?day=6&price=10");
  await waitForScripts(page);
  await page.clock.fastForward("02:00:00");

  await page.evaluate('dispatchEvent(new Event("focus"))');

  await expect.poll(() => app.database.calls.length).toBe(2);
  expect(app.database.calls[1].body).toMatchObject({
    page_offset: 0,
    on_weekdays: [6],
    price_limit: 10,
  });
});

test("trying again after a failed load keeps the filters", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(30));
  await page.goto("/?day=6");
  await waitForScripts(page);
  await page.route(/\/upcoming-events\?/, (route) => route.abort(), {
    times: 1,
  });
  await scrollToEnd(page);

  await page.getByRole("button", { name: "Опитайте отново" }).click();

  await expect(cards(page)).toHaveCount(30);
  expect(app.database.calls.at(-1)!.body).toMatchObject({
    on_weekdays: [6],
    page_offset: 25,
  });
});

test("applying while the database can't be reached gives the error page", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(26));
  await page.goto("/");
  await waitForScripts(page);

  await app.database.whileUnreachable(async () => {
    await chooseSaturday(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Нещо се обърка",
    );
  });

  await expect(page.getByText("Няма събития")).toHaveCount(0);
  await expect(cards(page)).toHaveCount(0);
});

const SHORTCUTS = ["Събота и неделя", "Безплатни", "Сутрин"];
const shortcut = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true });
const marked = (page: Page) => page.locator('main a[aria-current="true"]');

test.describe("shortcuts without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("Weekend: the shortcut opens the list as the filters do", async ({
    app,
    page,
  }) => {
    app.database.answerWithRows(cardRows(1));
    await page.goto("/?age=5");

    await shortcut(page, "Събота и неделя").click();

    await expect(page).toHaveURL(/\/\?day=6&day=7$/);
    await expect(
      page.getByText("Избрани филтри: събота, неделя", { exact: true }),
    ).toBeVisible();
    await expect(marked(page)).toHaveText(["Събота и неделя"]);
    await openPanel(page);
    await expect(box(page, "Събота")).toBeChecked();
    await expect(box(page, "Неделя")).toBeChecked();
    await expect(list(page, "Възраст на детето")).toHaveValue("");
  });
});

test("Other filters were chosen: a shortcut gives a new list from its top", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(30));
  await page.goto("/?age=5");
  await waitForScripts(page);
  await page.evaluate("window.samePage = true");
  await openPanel(page);
  await shortcut(page, "Сутрин").scrollIntoViewIfNeeded();
  app.database.answerWithRows(cardRows(28));

  await shortcut(page, "Сутрин").click();

  await expect(page).toHaveURL(/\/\?time=morning$/);
  await expect(
    page.getByText("Избрани филтри: сутрин", { exact: true }),
  ).toBeVisible();
  await expect(marked(page)).toHaveText(["Сутрин"]);
  await expect(news(page)).toHaveText(NEW_LIST);
  await expect(cards(page)).toHaveCount(25);
  await expect(box(page, "Събота")).toBeHidden();
  expect(await scrollPlace(page)).toBe(0);
  await expect(
    page.getByRole("heading", { name: "Предстоящи събития" }),
  ).toBeFocused();
  expect(await page.evaluate("window.samePage")).toBe(true);
});

test("the shortcut that is already chosen gives a new list too", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(30));
  await page.goto("/?price=free");
  await waitForScripts(page);
  await scrollToEnd(page);
  await expect(cards(page)).toHaveCount(30);
  await openPanel(page);

  await shortcut(page, "Безплатни").click();

  await expect(news(page)).toHaveText(NEW_LIST);
  await expect(cards(page)).toHaveCount(25);
  await expect(page).toHaveURL(/\/\?price=free$/);
  await expect(box(page, "Събота")).toBeHidden();
  await expect(marked(page)).toHaveText(["Безплатни"]);
  expect(await scrollPlace(page)).toBe(0);
  await expect(
    page.getByRole("heading", { name: "Предстоящи събития" }),
  ).toBeFocused();
});

test("a shortcut followed before gives a new list, not the kept one", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(30));
  await page.goto("/?price=free");
  await waitForScripts(page);
  await scrollToEnd(page);
  await expect(cards(page)).toHaveCount(30);
  await shortcut(page, "Сутрин").click();
  await expect(marked(page)).toHaveText(["Сутрин"]);

  await shortcut(page, "Безплатни").click();

  await expect(marked(page)).toHaveText(["Безплатни"]);
  await expect(cards(page)).toHaveCount(25);
  expect(app.database.calls.at(-1)!.body).toMatchObject({
    price_limit: 0,
    page_offset: 0,
  });
});

const NEW_TAB: [string, Parameters<Locator["click"]>[0]][] = [
  ["Ctrl", { modifiers: ["ControlOrMeta"] }],
  ["the middle button", { button: "middle" }],
];
for (const [how, click] of NEW_TAB) {
  test(`a shortcut opens a new tab with ${how}, and nothing changes here`, async ({
    app,
    context,
    page,
  }) => {
    app.database.answerWithRows(cardRows(30));
    await page.goto("/?price=free");
    await waitForScripts(page);
    await scrollToEnd(page);
    await expect(cards(page)).toHaveCount(30);
    await page.getByRole("link", { name: "Изчистете филтрите" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(cards(page)).toHaveCount(25);
    await openPanel(page);
    await box(page, "Събота").check();

    const opened = context.waitForEvent("page");
    await shortcut(page, "Безплатни").click(click);

    const tab = await opened;
    await expect(tab).toHaveURL(/\/\?price=free$/);
    await tab.close();
    await expect(page).toHaveURL(/\/$/);
    await expect(box(page, "Събота")).toBeChecked();
    await expect(box(page, "Събота")).toBeVisible();
    // The list kept for going back is still there.
    await page.goBack();
    await expect(marked(page)).toHaveText(["Безплатни"]);
    await expect(cards(page)).toHaveCount(30);
  });
}

test("Back, reload: after a shortcut they do the same as after the filters", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(26));
  await page.goto("/?age=5");
  await waitForScripts(page);
  app.database.answerWithRows(cardRows(2));
  await shortcut(page, "Събота и неделя").click();
  await expect(marked(page)).toHaveText(["Събота и неделя"]);
  await expect(cards(page)).toHaveCount(2);

  await page.reload();

  await expect(marked(page)).toHaveText(["Събота и неделя"]);
  await expect(cards(page)).toHaveCount(2);

  await page.goBack();

  await expect(page).toHaveURL(/\/\?age=5$/);
  await expect(page.getByText("Избрани филтри: дете на 5 г.")).toBeVisible();
  await expect(marked(page)).toHaveCount(0);
  await expect(cards(page)).toHaveCount(25);
});

test("a lost connection: a shortcut gives the error page", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(26));
  await page.goto("/");
  await waitForScripts(page);

  await app.database.whileUnreachable(async () => {
    await shortcut(page, "Сутрин").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Нещо се обърка",
    );
  });

  await expect(cards(page)).toHaveCount(0);
});

test("a lost connection: the shortcut already chosen keeps the old list", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(30));
  await page.goto("/?price=free");
  await waitForScripts(page);
  await scrollToEnd(page);
  await expect(cards(page)).toHaveCount(30);
  await openPanel(page);
  await page.route(/\.data(\?|$)/, (route) => route.abort());

  await shortcut(page, "Безплатни").click();

  await expect(
    page.getByRole("paragraph").filter({ hasText: "Списъкът може да е остарял." }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Опитайте отново" }),
  ).toBeVisible();
  await expect(cards(page)).toHaveCount(30);
  await expect(marked(page)).toHaveText(["Безплатни"]);
  await expect(box(page, "Събота")).toBeHidden();
  // The keyboard goes on from the shortcut.
  await page.keyboard.press("Tab");
  await expect(shortcut(page, "Сутрин")).toBeFocused();
});

test("another shortcut keeps the focus until its list is there", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(2));
  await page.goto("/?price=free");
  await waitForScripts(page);
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\.data(\?|$)/, async (route) => {
    await released;
    await route.continue();
  });
  const asked = page.waitForRequest(/\.data(\?|$)/);
  await shortcut(page, "Сутрин").focus();

  await page.keyboard.press("Enter");

  await asked;
  await expect(shortcut(page, "Сутрин")).toBeFocused();
  release();
  await expect(marked(page)).toHaveText(["Сутрин"]);
  await expect(
    page.getByRole("heading", { name: "Предстоящи събития" }),
  ).toBeFocused();
});

test("Chosen in the panel: the shortcut is marked until one more is chosen", async ({
  app,
  page,
}) => {
  app.database.answerWithRows(cardRows(26));
  await page.goto("/");
  await waitForScripts(page);
  const weekend = shortcut(page, "Събота и неделя");
  await expect(weekend).toBeVisible();
  await expect(marked(page)).toHaveCount(0);
  await expect(weekend.locator("svg")).toHaveCount(0);

  await openPanel(page);
  await box(page, "Събота").check();
  await box(page, "Неделя").check();
  await apply(page).click();

  await expect(marked(page)).toHaveText(["Събота и неделя"]);
  // A tick, not only a colour.
  await expect(weekend.locator("svg")).toBeVisible();
  await expect(weekend).toHaveCSS("background-color", "rgb(251, 230, 162)");

  await openPanel(page);
  await list(page, "Възраст на детето").selectOption("5 г.");
  await apply(page).click();

  await expect(page).toHaveURL(/age=5$/);
  await expect(marked(page)).toHaveCount(0);
  await expect(weekend.locator("svg")).toHaveCount(0);
});

type Place = { x: number; y: number; width: number; height: number };

for (const width of [320, 390, 768, 1280]) {
  test(`Narrow phone: filters and shortcuts fit ${width} pixels`, async ({
    app,
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    app.database.answerWithRows(cardRows(1));

    for (const address of [
      "/",
      "/?day=6&day=7",
      "/?price=free",
      "/?time=morning",
    ]) {
      for (const opened of [false, true]) {
        await page.goto(address);
        if (opened) await openPanel(page);
        expect(
          await page.evaluate("document.documentElement.scrollWidth"),
        ).toBeLessThanOrEqual(width);

        const parts = [
          page.locator("details"),
          ...SHORTCUTS.map((name) => shortcut(page, name)),
        ];
        let before: Place | null = null;
        for (const part of parts) {
          const place: Place = (await part.boundingBox())!;
          expect(place.height).toBeGreaterThanOrEqual(44);
          expect(place.x).toBeGreaterThanOrEqual(0);
          expect(place.x + place.width).toBeLessThanOrEqual(width);
          const { scrollWidth, clientWidth } = await part.evaluate(sizes);
          expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
          // Beside the part before or below it, also when the panel is open.
          expect(
            before === null ||
              place.x >= before.x + before.width ||
              place.y >= before.y + before.height,
          ).toBe(true);
          before = place;
        }
      }
    }
  });
}
