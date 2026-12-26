import type { Page } from "@playwright/test";

import { reviewLink } from "../../app/lib/review-link.server";
import { accountNotices } from "../../app/texts/accounts-bg";
import { reviewNotices, submissionNotices } from "../../app/texts/bg";
import { myEventNotices } from "../../app/texts/my-event-bg";
import { reportNotices } from "../../app/texts/report-bg";
import type { ReviewRow } from "../stand-in-database";
import { SITE_KEY } from "../stand-in-email-service";
import { type App, expect, test } from "./app-test";

test.use({ sendsEmails: true, hasAccounts: true });

const ID = "5eed0000-0000-4000-8000-000000000001";
const EMAIL = "ana@example.test";

/** An event that waits, which the email address above has sent. */
function addEvent(app: App, changes: Partial<ReviewRow> = {}) {
  const performance = {
    starts_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    ends_at: null,
  };
  const event: ReviewRow = {
    event_id: ID,
    title: "Ателие за маски",
    category: "workshop",
    description: "Правим маски.",
    venue: "Работилница Пример",
    address: "ул. Примерна 1",
    area: null,
    age_min: 4,
    age_max: null,
    price_min: null,
    price_max: null,
    organiser: "Клуб Пример",
    organiser_url: null,
    performances: [performance],
    last_performance: performance,
    checked_at: null,
    contact_email: EMAIL,
    decision: null,
    refusal_reason: null,
    is_over: false,
    is_published: false,
    ...changes,
  };
  app.database.reviews.push(event);
  return event;
}

/** Until React has taken over; only then a button leaves the page open. */
const open = (page: Page, path: string) =>
  page.goto(path, { waitUntil: "networkidle" });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const notice = (page: Page, text: string) =>
  page.getByRole("region", { name: text });

/**
 * From now on no step reaches the site, so none gets an answer. Loading still
 * works: an own event's page loads again after every step.
 */
const loseSteps = (page: Page) =>
  page.route(/\.data/, (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );

test("signing in: the address stays", async ({ page }) => {
  await open(page, "/sign-in");
  const email = page.getByRole("textbox", { name: "Имейл" });
  await email.fill(EMAIL);
  await loseSteps(page);

  await button(page, "Изпратете ми код").click();

  await expect(notice(page, accountNotices.noAnswer)).toBeVisible();
  await expect(email).toHaveValue(EMAIL);
});

test("reporting a mistake: the kind and the text stay", async ({
  app,
  page,
}) => {
  app.database.answerWithEvents([
    addEvent(app, { decision: "approved", is_published: true }),
  ]);
  await open(page, `/events/${ID}/report`);
  const kind = page.getByRole("radio", { name: "Мястото", exact: true });
  const message = page.getByLabel(/^Какво е вярното/);
  await kind.check();
  await message.fill("Залата е друга.");
  await loseSteps(page);

  await button(page, "Изпратете").click();

  await expect(notice(page, reportNotices.noAnswer)).toBeVisible();
  await expect(kind).toBeChecked();
  await expect(message).toHaveValue("Залата е друга.");
});

test("refusing an event: the reason stays", async ({ app, page }) => {
  addEvent(app);
  const siteUrl = new URL(app.siteUrl).origin;
  await open(page, await reviewLink({ siteKey: SITE_KEY, siteUrl }, ID));
  const reason = page.getByLabel("Причина (по избор)");
  await reason.fill("За възрастни.");
  await loseSteps(page);

  await button(page, "Откажете събитието").click();

  await expect(notice(page, reviewNotices.noAnswer)).toBeVisible();
  await expect(reason).toHaveValue("За възрастни.");
});

test("sending an event that is too large: what was typed stays", async ({
  page,
}) => {
  await open(page, "/submit-event");
  const title = page.getByRole("textbox", { name: "Заглавие", exact: true });
  await title.fill("Ателие за маски");
  // The site takes 64 KB at most.
  await page.getByRole("textbox", { name: "Описание" }).fill("x".repeat(66_000));

  await button(page, "Вижте как ще изглежда").click();

  await expect(notice(page, submissionNotices.tooLarge)).toBeVisible();
  await expect(title).toHaveValue("Ателие за маски");
});

test("cancelling an own event and deleting the account, without fields", async ({
  app,
  page,
}) => {
  addEvent(app, { decision: "approved", is_published: true });
  await open(page, "/sign-in");
  await page.getByRole("textbox", { name: "Имейл" }).fill(EMAIL);
  await button(page, "Изпратете ми код").click();
  // The code is made only once the next step is shown.
  await expect(
    page.getByRole("heading", { name: "Напишете кода" }),
  ).toBeVisible();
  await page
    .getByLabel("Код от имейла")
    .fill(app.database.accounts.codeFor(EMAIL)!);
  await button(page, "Вход").click();
  await expect(page).toHaveURL(/\/my-events$/);
  await open(page, `/my-events/${ID}`);
  await loseSteps(page);

  await button(page, "Отменете събитието").click();

  await expect(notice(page, myEventNotices.noAnswer)).toBeVisible();
  await expect(button(page, "Отменете събитието")).toBeVisible();

  await open(page, "/delete-account");
  await button(page, "Изтрийте профила").click();

  await expect(notice(page, accountNotices.noAnswer)).toBeVisible();
});
