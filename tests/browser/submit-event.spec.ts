import type { Page } from "@playwright/test";

import { sofiaDay } from "../../app/domain/event-details";
import { expect, test } from "./app-test";

const ADDRESS = "/submit-event";
/** The app uses the real clock, so the dates are counted from today. */
const inDays = (days: number) =>
  sofiaDay(new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString());

const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const title = (page: Page) => field(page, "Заглавие (задължително)");
const email = (page: Page) => field(page, "Вашият имейл (задължително)");
const days = (page: Page) => page.getByLabel(/^Ден /);
const starts = (page: Page) => page.getByLabel(/^Начало /);
const ends = (page: Page) => page.getByLabel(/^Край /);
/** Not the copy at the start of the form, which only Enter presses. */
const toPreview = (page: Page) =>
  page.getByRole("button", { name: "Вижте как ще изглежда" });
const addDate = (page: Page) =>
  page.getByRole("button", { name: "Добавете още една дата" });
const toForm = (page: Page) =>
  page.getByRole("button", { name: "Променете данните" });
const mistakes = (page: Page) =>
  page.getByRole("region", { name: "Поправете тези грешки" });
const previewHeading = (page: Page) =>
  page.getByRole("heading", { name: "Така ще изглежда събитието" });
const notice = (page: Page, text: RegExp) =>
  page.getByRole("region", { name: text });
const formHeading = (page: Page) =>
  page.getByRole("heading", { name: "Изпратете събитие" });

async function fillIn(page: Page) {
  await title(page).fill("Ателие за маски");
  await field(page, "Вид (задължително)").selectOption("Работилница");
  await field(page, "Описание (задължително)").fill("Правим маски.\nЗаедно.");
  await days(page).first().fill(inDays(30));
  await starts(page).first().fill("11:00");
  await field(page, "Място (задължително)").fill("Работилница Пример");
  await field(page, "Адрес (задължително)").fill("ул. Примерна 1");
  await field(page, "Най-малка възраст (задължително)").selectOption("4 г.");
  await field(page, "Име на организатора (задължително)").fill("Клуб Пример");
  await email(page).fill("sender@example.test");
}

/** Whether React has taken over: only then an answer leaves the page alone. */
async function openWithScripts(page: Page) {
  await page.goto(ADDRESS, { waitUntil: "networkidle" });
  await page.evaluate("window.samePage = true");
}
const isSamePage = (page: Page) => page.evaluate("window.samePage === true");

for (const scripts of [true, false]) {
  test.describe(scripts ? "with scripts" : "without scripts", () => {
    test.use({ javaScriptEnabled: scripts });

    test("the whole way to the preview and back, with a keyboard", async ({
      app,
      page,
    }) => {
      if (scripts) await openWithScripts(page);
      else await page.goto(ADDRESS);
      await fillIn(page);

      await addDate(page).press("Enter");
      await expect(days(page)).toHaveCount(2);
      await expect(days(page).nth(1)).toBeFocused();
      await days(page).nth(1).fill(inDays(31));
      await starts(page).nth(1).fill("10:30");
      await ends(page).nth(1).fill("11:15");

      await title(page).fill("");
      await toPreview(page).press("Space");
      await expect(mistakes(page)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(
        page.getByRole("link", { name: "Напишете заглавие." }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(title(page)).toBeFocused();
      await expect(title(page)).toHaveAccessibleDescription(
        "Напишете заглавие.",
      );
      await page.keyboard.type("Ателие за маски");

      // Enter in a field asks for the preview, and adds no date.
      await page.keyboard.press("Enter");
      await expect(previewHeading(page)).toBeFocused();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Ателие за маски",
      );
      await expect(page.getByText("10:30–11:15")).toBeVisible();

      await toForm(page).press("Enter");
      await expect(formHeading(page)).toBeFocused();
      await expect(title(page)).toHaveValue("Ателие за маски");
      await expect(field(page, "Описание (задължително)")).toHaveValue(
        "Правим маски.\nЗаедно.",
      );
      await expect(field(page, "Вид (задължително)")).toHaveValue("workshop");
      await expect(days(page)).toHaveCount(2);
      await expect(days(page).nth(1)).toHaveValue(inDays(31));
      await expect(starts(page).nth(1)).toHaveValue("10:30");
      await expect(ends(page).nth(1)).toHaveValue("11:15");
      await expect(email(page)).toHaveValue("sender@example.test");
      if (scripts) expect(await isSamePage(page)).toBe(true);
      expect(app.database.calls).toEqual([]);
    });
  });
}

test("while an answer is awaited the buttons are off, and typing goes on", async ({
  page,
}) => {
  await openWithScripts(page);
  await fillIn(page);
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  let requests = 0;
  await page.route(/submit-event\.data/, async (route) => {
    requests += 1;
    await released;
    await route.continue();
  });

  await addDate(page).click();
  await expect(addDate(page)).toBeDisabled();
  await expect(toPreview(page)).toBeDisabled();
  await expect(page.getByText("Зарежда се…")).toBeVisible();
  await title(page).fill("Друго заглавие");
  await title(page).press("Enter");
  release();

  await expect(days(page).nth(1)).toBeFocused();
  await expect(days(page).nth(1)).toBeInViewport();
  await expect(addDate(page)).toBeEnabled();
  await expect(title(page)).toHaveValue("Друго заглавие");
  await expect(email(page)).toHaveValue("sender@example.test");
  expect(requests).toBe(1);
});

test("the mistakes stay while the fields are corrected one by one", async ({
  page,
}) => {
  await openWithScripts(page);
  await toPreview(page).click();
  await expect(mistakes(page)).toBeFocused();

  await page.getByRole("link", { name: "Напишете имейла си." }).click();
  await expect(email(page)).toBeFocused();
  await expect(email(page)).toBeInViewport();
  await expect(mistakes(page).getByRole("link")).toHaveCount(9);

  // The list is there already, and is read again.
  await email(page).fill("sender@");
  await toPreview(page).click();
  await expect(mistakes(page)).toBeFocused();
  await expect(email(page)).toHaveAccessibleDescription(/Проверете имейла си/);
  await expect(email(page)).toHaveValue("sender@");
});

/** Everything that `fillIn` enters. */
async function expectFilledIn(page: Page) {
  await expect(title(page)).toHaveValue("Ателие за маски");
  await expect(field(page, "Вид (задължително)")).toHaveValue("workshop");
  await expect(field(page, "Описание (задължително)")).toHaveValue(
    "Правим маски.\nЗаедно.",
  );
  await expect(days(page).first()).toHaveValue(inDays(30));
  await expect(starts(page).first()).toHaveValue("11:00");
  await expect(field(page, "Адрес (задължително)")).toHaveValue(
    "ул. Примерна 1",
  );
  await expect(
    field(page, "Най-малка възраст (задължително)"),
  ).toHaveValue("4");
  await expect(email(page)).toHaveValue("sender@example.test");
}

test("Back from the preview shows the form with everything in it", async ({
  app,
  page,
}) => {
  await page.goto("/");
  await openWithScripts(page);
  // Mistakes are no place of their own to go back to.
  await toPreview(page).click();
  await expect(mistakes(page)).toBeFocused();
  await fillIn(page);
  await toPreview(page).click();
  await expect(previewHeading(page)).toBeFocused();

  await page.goBack();
  await expect(formHeading(page)).toBeFocused();
  await expect(formHeading(page)).toBeInViewport();
  await expect(mistakes(page)).toHaveCount(0);
  await expectFilledIn(page);

  // The preview could be out of date by now, so the form stays.
  await title(page).fill("Друго заглавие");
  await page.goForward();
  await expect(title(page)).toHaveValue("Друго заглавие");
  await expect(previewHeading(page)).toHaveCount(0);
  await title(page).fill("Ателие за маски");
  await page.goBack();
  await expectFilledIn(page);

  await toPreview(page).click();
  await expect(previewHeading(page)).toBeFocused();
  await toForm(page).click();
  await expect(formHeading(page)).toBeFocused();
  await expectFilledIn(page);
  await toPreview(page).click();
  await expect(previewHeading(page)).toBeFocused();
  await page.goBack();
  await expect(formHeading(page)).toBeFocused();
  await expectFilledIn(page);
  expect(await isSamePage(page)).toBe(true);

  // However many previews there were, the page before is one step away.
  await page.goBack();
  await expect(page).toHaveURL(app.siteUrl);
});

test("tapping twice to change the details stays on the form", async ({
  page,
}) => {
  await page.goto("/");
  await openWithScripts(page);
  await fillIn(page);
  await toPreview(page).click();
  await expect(previewHeading(page)).toBeFocused();

  await toForm(page).dblclick();

  await expect(formHeading(page)).toBeFocused();
  await expectFilledIn(page);
});

test("without a connection nothing typed is lost, and trying again works", async ({
  context,
  page,
}) => {
  await openWithScripts(page);
  await fillIn(page);
  await context.setOffline(true);

  await addDate(page).click();
  await expect(notice(page, /Не получихме отговор/)).toBeFocused();
  await expect(notice(page, /Не получихме отговор/)).toBeInViewport();
  await expectFilledIn(page);
  await expect(days(page)).toHaveCount(1);
  await toPreview(page).click();
  await expect(toPreview(page)).toBeEnabled();
  await expect(notice(page, /Не получихме отговор/)).toBeFocused();
  await expectFilledIn(page);

  await context.setOffline(false);
  await addDate(page).click();
  await expect(days(page).nth(1)).toBeFocused();
  await expect(notice(page, /Не получихме отговор/)).toHaveCount(0);
  await toPreview(page).click();
  await expect(previewHeading(page)).toBeFocused();

  // Going back to the form needs no connection.
  await context.setOffline(true);
  await toForm(page).click();
  await expect(formHeading(page)).toBeFocused();
  await expectFilledIn(page);
});

test("an error of the site isn't taken for a lost connection", async ({
  page,
}) => {
  await openWithScripts(page);
  await page.route(/submit-event\.data/, (route) =>
    route.fulfill({ status: 500, body: "x" }),
  );

  await toPreview(page).click();

  await expect(
    page.getByRole("heading", { name: "Нещо се обърка" }),
  ).toBeFocused();
});

test("far too much text is refused, and stays in the form", async ({
  page,
}) => {
  await openWithScripts(page);
  await fillIn(page);
  const description = field(page, "Описание (задължително)");
  await description.fill("ж".repeat(12_000));
  await toPreview(page).click();

  await expect(notice(page, /Текстът е твърде дълъг/)).toBeFocused();
  await expect(description).toHaveValue("ж".repeat(12_000));

  await description.fill("По-кратко.");
  await toPreview(page).click();
  await expect(previewHeading(page)).toBeFocused();
});

test("the organiser's link isn't pinned over the preview", async ({ page }) => {
  await openWithScripts(page);
  await fillIn(page);
  await field(page, "Сайт на организатора (по избор)").fill(
    "https://example.test/",
  );
  // Long enough that a pinned link would lie over it.
  await field(page, "Описание (задължително)").fill("ред\n".repeat(60));
  await toPreview(page).click();
  await expect(previewHeading(page)).toBeFocused();

  await expect(
    page.getByRole("link", { name: /Към сайта на организатора/ }),
  ).not.toBeInViewport();
});

test("leaving the page forgets what was typed", async ({ page }) => {
  await openWithScripts(page);
  await fillIn(page);
  await addDate(page).click();
  await expect(days(page)).toHaveCount(2);
  await toPreview(page).click();
  await expect(previewHeading(page)).toBeFocused();

  const kept = await page.evaluate(
    "JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, history.state, location.href])",
  );
  expect(kept).not.toContain("example.test");
  expect(kept).not.toContain("маски");
  await page.goto("/");
  await page.goto(ADDRESS);

  await expect(title(page)).toHaveValue("");
  await expect(email(page)).toHaveValue("");
  await expect(days(page)).toHaveCount(1);
  await expect(days(page)).toHaveValue("");
});

const LONG_WORD = "Ж".repeat(115);

for (const width of [320, 390]) {
  test.describe(`on a screen ${width} pixels wide`, () => {
    test.use({ viewport: { width, height: 700 } });
    const pageWidth = (page: Page) =>
      page.evaluate("document.documentElement.scrollWidth");

    /** Nothing sticks out, and what is tapped is large enough. */
    async function expectToFit(page: Page) {
      expect(await pageWidth(page)).toBeLessThanOrEqual(width);
      const controls = page.locator(
        "main :is(input, select, textarea, button):not([type=hidden], [aria-hidden], [type=checkbox])",
      );
      for (const control of await controls.all()) {
        const place = (await control.boundingBox())!;
        expect(place.x).toBeGreaterThanOrEqual(0);
        expect(place.x + place.width).toBeLessThanOrEqual(width);
        expect(place.height).toBeGreaterThanOrEqual(44);
      }
    }

    test("ten dates and every mistake fit", async ({ page }) => {
      await openWithScripts(page);
      for (let count = 2; count <= 10; count++) {
        await addDate(page).click();
        await expect(days(page)).toHaveCount(count);
        await expect(days(page).nth(count - 1)).toBeFocused();
      }
      await expect(addDate(page)).toHaveCount(0);
      for (let row = 0; row < 10; row++) {
        await days(page).nth(row).fill(inDays(30));
        if (row % 2) {
          await starts(page).nth(row).fill("11:00");
          await ends(page).nth(row).fill("10:00");
        }
      }
      await field(page, "Безплатно (по избор)").check();
      await field(page, "Цена или най-ниска цена, в евро (по избор)").fill("8");
      await field(page, "Сайт на организатора (по избор)").fill(LONG_WORD);
      await email(page).fill(LONG_WORD);
      await toPreview(page).click();

      await expect(mistakes(page)).toBeFocused();
      // Title, category, description, ten dates, place, address, age, price,
      // organiser, link and email.
      await expect(mistakes(page).getByRole("link")).toHaveCount(20);
      await expectToFit(page);
    });

    test("the preview fits, also with long words", async ({ page }) => {
      await openWithScripts(page);
      await fillIn(page);
      await title(page).fill(LONG_WORD);
      await field(page, "Описание (задължително)").fill(
        `https://example.test/${"x".repeat(300)}`,
      );
      await field(page, "Място (задължително)").fill(LONG_WORD);
      await field(page, "Адрес (задължително)").fill(LONG_WORD);
      await field(page, "Име на организатора (задължително)").fill(LONG_WORD);
      await field(page, "Сайт на организатора (по избор)").fill(
        `https://example.test/${"x".repeat(300)}`,
      );
      await email(page).fill(`${"x".repeat(200)}@example.test`);
      await toPreview(page).click();

      await expect(previewHeading(page)).toBeFocused();
      await expect(previewHeading(page)).toBeInViewport();
      await expectToFit(page);
    });
  });
}
