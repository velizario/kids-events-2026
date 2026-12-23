import { expect, test } from "./app-test";

test.use({ viewport: { width: 320, height: 640 } });

test("the page for an unknown address fits a narrow phone", async ({
  page,
}) => {
  expect((await page.goto("/no-such-page"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(320);
});
