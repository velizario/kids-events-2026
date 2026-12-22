import { expect, test as base, type Page } from "@playwright/test";

import { startApp } from "../app-server";
import type { CardRow } from "../stand-in-database";

type App = Awaited<ReturnType<typeof startApp>>;

/**
 * Browser tests against the real app with a stand-in database. A test also
 * fails on any error in the browser, such as a page that React can't take over.
 */
export const test = base.extend<{ noBrowserErrors: void }, { app: App }>({
  app: [
    async ({ browser }, provide) => {
      const app = await startApp();
      await prepareDependencies(app, await browser.newPage());
      await provide(app);
      await app.stop();
    },
    { scope: "worker", timeout: 120_000 },
  ],

  baseURL: async ({ app }, provide) => {
    app.reset();
    await provide(app.siteUrl);
  },

  noBrowserErrors: [
    async ({ page }, provide) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      page.on("console", (message) => {
        // The browser reports each failed load itself; some tests cause them.
        const expected = message.text().startsWith("Failed to load resource");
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

/**
 * Vite reloads open pages when it finds that they need a library it hasn't
 * prepared. So before the tests, one page uses all the code there is.
 */
async function prepareDependencies(app: App, page: Page) {
  app.database.answerWithRows(cardRows(26));
  await page.goto(app.siteUrl);
  await expect(page.getByRole("link")).toHaveCount(0);
  await page.evaluate("scrollTo(0, document.body.scrollHeight)");
  await expect(page.getByRole("article")).toHaveCount(26);
  await expect.poll(app.preparesDependencies).toBe(false);
  await page.close();
}
