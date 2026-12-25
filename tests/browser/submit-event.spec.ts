import type { Page } from "@playwright/test";

import { sofiaDay } from "../../app/domain/event-details";
import { expect, test } from "./app-test";

const ADDRESS = "/submit-event";
/** The app uses the real clock, so the dates are counted from today. */
const inDays = (days: number) =>
  sofiaDay(new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString());

const field = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });
const list = (page: Page, name: string) =>
  page.getByRole("combobox", { name, exact: true });
const kind = (page: Page, name: string) =>
  page.getByRole("radio", { name, exact: true });
/** The field beside the buttons, which only scripts show. */
const writtenKind = (page: Page) => list(page, "Напишете вида");
const unknownKind = (page: Page) => page.getByText(/^Няма такъв вид/);
const youngest = (page: Page) =>
  page
    .getByRole("group", { name: "Възраст", exact: true })
    .getByRole("combobox", { name: "От", exact: true });
const price = (page: Page, name: "От" | "До") =>
  page
    .getByRole("group", { name: "Цена в евро", exact: true })
    .getByRole("textbox", { name, exact: true });
const free = (page: Page) =>
  page.getByRole("checkbox", { name: "Безплатно", exact: true });
const title = (page: Page) => field(page, "Заглавие");
const email = (page: Page) => field(page, "Вашият имейл");
const days = (page: Page) => field(page, "Ден");
const starts = (page: Page) => field(page, "Начало");
const ends = (page: Page) => field(page, "Край");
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

/** What is written and the buttons always show the same choice. */
async function writeKinds(page: Page) {
  await writtenKind(page).fill("театър");
  await expect(kind(page, "Театър")).toBeChecked();

  await writtenKind(page).fill("Цирк");
  await writtenKind(page).press("Tab");
  await expect(unknownKind(page)).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(writtenKind(page)).toHaveValue("Цирк");

  await kind(page, "Театър").check();
  await expect(writtenKind(page)).toHaveValue("Театър");
  await expect(unknownKind(page)).toBeHidden();
}

async function fillIn(page: Page) {
  await title(page).fill("Ателие за маски");
  await kind(page, "Работилница").check();
  await field(page, "Описание").fill("Правим маски.\nЗаедно.");
  await days(page).first().fill(inDays(30));
  await starts(page).first().fill("11:00");
  await field(page, "Място").fill("Работилница Пример");
  await field(page, "Адрес").fill("ул. Примерна 1");
  await youngest(page).selectOption("4 г.");
  await field(page, "Име на организатора").fill("Клуб Пример");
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
      if (scripts) {
        await writeKinds(page);
      } else {
        await expect(writtenKind(page)).toHaveCount(0);
        await kind(page, "Театър").check();
      }
      await fillIn(page);
      await expect(kind(page, "Театър")).not.toBeChecked();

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
      await expect(field(page, "Описание")).toHaveValue(
        "Правим маски.\nЗаедно.",
      );
      await expect(kind(page, "Работилница")).toBeChecked();
      if (scripts) await expect(writtenKind(page)).toHaveValue("Работилница");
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
  await expect(kind(page, "Работилница")).toBeChecked();
  await expect(field(page, "Описание")).toHaveValue("Правим маски.\nЗаедно.");
  await expect(days(page).first()).toHaveValue(inDays(30));
  await expect(starts(page).first()).toHaveValue("11:00");
  await expect(field(page, "Адрес")).toHaveValue("ул. Примерна 1");
  await expect(youngest(page)).toHaveValue("4");
  await expect(email(page)).toHaveValue("sender@example.test");
}

test("Ticking free after a price, and taking the tick back", async ({
  page,
}) => {
  await openWithScripts(page);
  await fillIn(page);
  await expect(free(page)).not.toBeChecked();
  await price(page, "От").fill("8");

  await free(page).check();
  await expect(price(page, "От")).toBeDisabled();
  await expect(price(page, "До")).toBeDisabled();

  await free(page).uncheck();
  await expect(price(page, "От")).toHaveValue("8");
  await price(page, "От").fill("9");
  await price(page, "До").fill("5");
  await toPreview(page).click();
  await expect(mistakes(page)).toBeFocused();

  // The price fields are off now, so a mistake in them leads to the tick.
  await free(page).check();
  await mistakes(page).getByRole("link").click();
  await expect(free(page)).toBeFocused();
  await toPreview(page).click();
  await expect(previewHeading(page)).toBeFocused();
  await expect(
    page.getByRole("article").getByText("Безплатно", { exact: true }),
  ).toBeVisible();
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
