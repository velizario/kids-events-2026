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
const toSend = (page: Page) =>
  page.getByRole("button", { name: "Изпратете събитието" });
const sentHeading = (page: Page) =>
  page.getByRole("heading", { name: "Получихме събитието" });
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

async function openPreview(page: Page, scripts = true) {
  if (scripts) await openWithScripts(page);
  else await page.goto(ADDRESS);
  await fillIn(page);
  await toPreview(page).click();
  await expect(previewHeading(page)).toBeFocused();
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

      await toPreview(page).press("Enter");
      await expect(previewHeading(page)).toBeFocused();
      await toSend(page).press("Enter");
      await expect(sentHeading(page)).toBeVisible();
      if (scripts) {
        await expect(sentHeading(page)).toBeFocused();
        await expect(sentHeading(page)).toBeInViewport();
        expect(await isSamePage(page)).toBe(true);
      }
      expect(app.database.submissions).toHaveLength(1);
    });
  });
}

test("when the answer gets lost, sending again stores nothing new", async ({
  app,
  page,
}) => {
  await openPreview(page);
  await page.route(/submit-event\.data/, async (route) => {
    await route.fetch({ maxRedirects: 0 });
    await route.abort();
  });
  await toSend(page).click();
  await expect(notice(page, /Не получихме отговор/)).toBeFocused();
  await expectFilledIn(page);
  expect(app.database.submissions).toHaveLength(1);

  await page.unroute(/submit-event\.data/);
  await toPreview(page).click();
  await expect(previewHeading(page)).toBeFocused();
  await toSend(page).click();

  await expect(sentHeading(page)).toBeFocused();
  expect(app.database.calls).toHaveLength(2);
  expect(app.database.submissions).toHaveLength(1);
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
