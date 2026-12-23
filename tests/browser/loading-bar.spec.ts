import { cardRows, eventRow, expect, test } from "./app-test";

test.use({ viewport: { width: 320, height: 640 } });

test("the loading bar is at the top, and stays on the screen", async ({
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
  expect((await bar.boundingBox())!.y).toBe(0);

  await page.evaluate("scrollTo(0, document.body.scrollHeight)");
  await expect.poll(() => page.evaluate("scrollY")).toBeGreaterThan(0);
  expect((await bar.boundingBox())!.y).toBe(0);
});
