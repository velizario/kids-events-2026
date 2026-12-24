import { expect, test as base, type Page } from "@playwright/test";

import { startApp } from "../app-server";
import type { CardRow, EventRow } from "../stand-in-database";
import { startStandInEmailService } from "../stand-in-email-service";

export type App = Awaited<ReturnType<typeof startApp>>;

/**
 * Browser tests against the real app with a stand-in database. A test also
 * fails on any error in the browser, such as a page that React can't take over.
 */
export const test = base.extend<
  { allowedError: string | null; noBrowserErrors: void },
  { app: App; sendsEmails: boolean; hasAccounts: boolean }
>({
  // Whether the app has email settings. They lead to a stand-in service.
  sendsEmails: [false, { option: true, scope: "worker" }],

  // Whether organisers can sign in.
  hasAccounts: [false, { option: true, scope: "worker" }],

  // Part of the one message that a test causes on purpose. Never set for all.
  allowedError: [null, { option: true }],

  app: [
    async ({ browser, sendsEmails, hasAccounts }, provide) => {
      const service = sendsEmails ? await startStandInEmailService() : null;
      const app = await startApp({
        emailSettings: service?.settings,
        hasAccounts,
      });
      await prepareDependencies(app, await browser.newPage());
      await provide(app);
      await app.stop();
      await service?.stop();
    },
    { scope: "worker", timeout: 120_000 },
  ],

  baseURL: async ({ app }, provide) => {
    app.reset();
    await provide(app.siteUrl);
  },

  noBrowserErrors: [
    async ({ page, allowedError }, provide) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      page.on("console", (message) => {
        // The browser reports each failed load itself; some tests cause them.
        const expected =
          message.text().startsWith("Failed to load resource") ||
          (allowedError !== null && message.text().includes(allowedError));
        if (message.type() === "error" && !expected) {
          errors.push(message.text());
        }
      });
      await provide();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Numbered from 1; the first 30 are on one day and the rest on the next. */
export function cardRows(count: number): CardRow[] {
  return Array.from({ length: count }, (_, index) => {
    const day = index < 30 ? "2027-01-08" : "2027-01-09";
    return {
      event_id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      day,
      title: `Събитие ${index + 1}`,
      category: "theatre",
      area: "Център",
      age_min: 3,
      age_max: 7,
      price_min: 8,
      price_max: 8,
      performances: [{ starts_at: `${day}T09:00:00Z`, ends_at: null }],
    };
  });
}

/** The event behind a card, with only the details that the card has. */
export function eventRow(card: CardRow): EventRow {
  return {
    ...card,
    description: null,
    venue: null,
    address: null,
    organiser: null,
    organiser_url: null,
    last_performance: card.performances.at(-1) ?? null,
    checked_at: null,
  };
}

/**
 * Vite reloads open pages when it finds that they need a library it hasn't
 * prepared. So before the tests, one page uses all the code there is.
 */
async function prepareDependencies(app: App, page: Page) {
  const rows = cardRows(26);
  app.database.answerWithRows(rows);
  app.database.answerWithEvents([eventRow(rows[0])]);
  await page.goto(app.siteUrl);
  // At least 25, because the page may already have loaded the last one.
  await expect(
    page.getByRole("article").nth(24),
    "the list shows its first 25 cards",
  ).toBeVisible();
  // Once React has taken over, the list needs no link to its next page.
  await expect(page.getByRole("link", { name: "Още събития" })).toHaveCount(0);
  await page.evaluate("scrollTo(0, document.body.scrollHeight)");
  await expect(page.getByRole("article")).toHaveCount(26);
  await expect.poll(app.preparesDependencies).toBe(false);
  await page.getByRole("link", { name: rows[0].title, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    rows[0].title,
  );
  await expect.poll(app.preparesDependencies).toBe(false);
  await page.close();
}
