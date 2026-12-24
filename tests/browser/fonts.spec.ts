import { cardRows, expect, test } from "./app-test";

test.use({ viewport: { width: 320, height: 640 } });

/** What the browser says about the site's fonts; those of the device aside. */
const siteFonts = `[...document.fonts]
  .filter(({ family }) => !family.includes("Fallback"))
  .map(({ family, status, display }) => ({
    family: family.replaceAll('"', ""), status, display,
  }))`;

type SiteFont = { family: string; status: string; display: string };

test("headings and text are shown in the site's fonts", async ({
  page,
  app,
}) => {
  app.database.answerWithRows(cardRows(1));
  await page.goto("/");

  await expect
    .poll(async () => {
      const fonts = await page.evaluate<SiteFont[]>(siteFonts);
      const loaded = fonts.filter(({ status }) => status === "loaded");
      return [...new Set(loaded.map(({ family }) => family))].sort();
    })
    .toEqual(["Sofia Sans", "Sofia Sans Extra Condensed"]);
});

test("Fonts don't arrive: all text is shown in a font of the device", async ({
  page,
  app,
}) => {
  const refused = new Set<string>();
  await page.route("**/*.woff2", (route) => {
    refused.add(new URL(route.request().url()).pathname);
    return route.abort();
  });
  app.database.answerWithRows(cardRows(1));
  await page.goto("/");

  // Cyrillic and Latin of both fonts.
  await expect.poll(() => refused.size).toBe(4);
  await expect
    .poll(async () => {
      const fonts = await page.evaluate<SiteFont[]>(siteFonts);
      return fonts.map(({ status }) => status);
    })
    .toEqual(["error", "error", "error", "error"]);
  // Until a font is refused, "swap" shows the text; others hide it at first.
  const fonts = await page.evaluate<SiteFont[]>(siteFonts);
  expect(fonts.map(({ display }) => display)).toEqual(Array(4).fill("swap"));

  const devtools = await page.context().newCDPSession(page);
  await devtools.send("DOM.enable");
  await devtools.send("CSS.enable");
  const { root } = await devtools.send("DOM.getDocument");
  for (const selector of ["h1", "h3", "article p", "summary"]) {
    const { nodeId } = await devtools.send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector,
    });
    const used = await devtools.send("CSS.getPlatformFontsForNode", { nodeId });
    expect(used.fonts, selector).not.toEqual([]);
    for (const { familyName } of used.fonts) {
      expect(familyName, selector).not.toContain("Sofia");
    }
  }
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(320);
});
