import type { Page } from "@playwright/test";

import { cardRows, eventRow, expect, test } from "./app-test";

const NOTICE = "Пробна версия. Събитията са измислени.";

test.use({ viewport: { width: 320, height: 640 } });

/** Each line of the notice, at both of its ends and in the middle. */
const NOTICE_UNCOVERED = `(() => {
  const notice = document.querySelector("header p");
  const range = document.createRange();
  range.selectNodeContents(notice);
  return [...range.getClientRects()].every((line) =>
    [line.left + 1, line.left + line.width / 2, line.right - 1].every((x) =>
      notice.contains(
        document.elementFromPoint(x, line.top + line.height / 2),
      ),
    ),
  );
})()`;

/** The whole notice is on the screen, nothing lies over it or beside it. */
async function expectWholeNotice(page: Page) {
  const notice = page.getByRole("banner").getByText(NOTICE);
  await expect(notice).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(NOTICE_UNCOVERED)).toBe(true);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(320);
}

test("the notice fits a narrow phone on every kind of page", async ({
  page,
  app,
}) => {
  const rows = cardRows(3);
  app.database.answerWithRows(rows);
  app.database.answerWithEvents([eventRow(rows[0])]);

  await page.goto("/");
  await expect(page.getByRole("article")).toHaveCount(3);
  await expectWholeNotice(page);

  await page.getByRole("link", { name: rows[0].title, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    rows[0].title,
  );
  await expectWholeNotice(page);

  await page.reload();
  await expectWholeNotice(page);

  expect((await page.goto("/no-such-page"))?.status()).toBe(404);
  await expectWholeNotice(page);
});

test("the loading bar doesn't cover the notice, and stays on the screen", async ({
  page,
  app,
}) => {
  const rows = cardRows(3);
  app.database.answerWithRows(rows);
  app.database.answerWithEvents([eventRow(rows[0])]);
  await page.goto("/");
  await expect(page.getByRole("article")).toHaveCount(3);
  // The next page never comes, so the bar stays.
  await page.route(/\.data(\?|$)/, () => {});

  await page.getByRole("link", { name: rows[0].title, exact: true }).click();
  const bar = page.getByText("Зарежда се…");
  await expect(bar).toBeVisible();
  // The bar lets taps through, so only the places of the two tell.
  const notice = (await page.getByRole("banner").boundingBox())!;
  expect((await bar.boundingBox())!.y).toBeGreaterThanOrEqual(
    notice.y + notice.height,
  );

  await page.evaluate("scrollTo(0, document.body.scrollHeight)");
  await expect.poll(async () => (await bar.boundingBox())?.y).toBe(0);
});
