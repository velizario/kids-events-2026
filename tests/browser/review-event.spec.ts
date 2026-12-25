import type { Page, Request } from "@playwright/test";

import { reviewLink } from "../../app/lib/review-link.server";
import type { ReviewRow } from "../stand-in-database";
import { SITE_KEY } from "../stand-in-email-service";
import { type App, expect, test } from "./app-test";

test.use({ sendsEmails: true });

const ID = "5eed0000-0000-4000-8000-000000000001";
const IN_A_MONTH = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

/** Adds an event that waits, and gives the link from the admin's email. */
async function addEvent(app: App, changes: Partial<ReviewRow> = {}) {
  const performances = [{ starts_at: IN_A_MONTH.toISOString(), ends_at: null }];
  app.database.reviews.push({
    event_id: ID,
    title: "Ателие за маски",
    category: "workshop",
    description: "Правим маски.\nЗаедно.",
    venue: "Работилница Пример",
    address: "ул. Примерна 1",
    area: "Център",
    age_min: 4,
    age_max: null,
    price_min: null,
    price_max: null,
    organiser: "Клуб Пример",
    organiser_url: "https://example.test/",
    performances,
    last_performance: performances[0],
    checked_at: null,
    contact_email: "sender@example.test",
    decision: null,
    refusal_reason: null,
    is_over: false,
    is_published: false,
    ...changes,
  });
  const siteUrl = new URL(app.siteUrl).origin;
  return reviewLink({ siteKey: SITE_KEY, siteUrl }, ID);
}

const toPublish = (page: Page) =>
  page.getByRole("button", { name: "Публикувайте събитието", exact: true });
const toRefuse = (page: Page) =>
  page.getByRole("button", { name: "Откажете събитието", exact: true });
const reason = (page: Page) => page.getByLabel("Причина (по избор)");
const decided = (page: Page, what: "публикувано" | "отказано") =>
  page.getByRole("heading", { name: `Вече е решено: събитието е ${what}.` });
const notice = (page: Page, text: RegExp) =>
  page.getByRole("region", { name: text });
const verdicts = (app: App) =>
  app.database.calls
    .filter(({ path }) => path.endsWith("/decide_submission"))
    .map(({ body }) => body.verdict);

/** Presses Tab until this has the focus, as someone without a mouse does. */
async function tabTo(page: Page, control: ReturnType<typeof toPublish>) {
  for (let presses = 0; presses < 15; presses++) {
    if (await control.and(page.locator(":focus")).count()) return;
    await page.keyboard.press("Tab");
  }
  await expect(control).toBeFocused();
}

/** Until React has taken over; only then a button leaves the page open. */
const openWithScripts = (page: Page, link: string) =>
  page.goto(link, { waitUntil: "networkidle" });

for (const scripts of [true, false]) {
  test.describe(scripts ? "with scripts" : "without scripts", () => {
    test.use({ javaScriptEnabled: scripts });
    const open = (page: Page, link: string) =>
      scripts ? openWithScripts(page, link) : page.goto(link);

    test("publishing with a keyboard", async ({ app, page }) => {
      const link = await addEvent(app);
      await open(page, link);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Ателие за маски",
      );

      await tabTo(page, toPublish(page));
      await page.keyboard.press("Enter");

      await expect(decided(page, "публикувано")).toBeFocused();
      await expect(decided(page, "публикувано")).toBeInViewport();
      await expect(page).toHaveURL(link);
      await expect(toRefuse(page)).toHaveCount(0);
      const toEvent = page.getByRole("link", {
        name: "Вижте страницата на събитието",
      });
      await tabTo(page, toEvent);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${app.siteUrl}events/${ID}`);
      expect(verdicts(app)).toEqual(["approved"]);
    });

    test("refusing with a keyboard, after a reason that is too long", async ({
      app,
      page,
    }) => {
      await open(page, await addEvent(app));

      await tabTo(page, reason(page));
      await reason(page).fill("ж".repeat(501));
      await page.keyboard.press("Tab");
      await expect(toRefuse(page)).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(reason(page)).toHaveAccessibleDescription(
        /Съкратете причината до 500 знака/,
      );
      await expect(reason(page)).toBeFocused();
      await expect(reason(page)).toBeInViewport();
      await expect(reason(page)).toHaveValue("ж".repeat(501));
      expect(verdicts(app)).toEqual([]);

      await reason(page).fill("За възрастни.\nСъжаляваме.");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Space");

      await expect(decided(page, "отказано")).toBeFocused();
      await expect(
        page.getByText("Причина: За възрастни. Съжаляваме."),
      ).toBeVisible();
      await expect(toPublish(page)).toHaveCount(0);
      expect(app.database.reviews[0].refusal_reason).toBe(
        "За възрастни.\nСъжаляваме.",
      );
    });

    test("leaving halfway decides nothing, and the link works again", async ({
      app,
      page,
    }) => {
      const link = await addEvent(app);
      await open(page, link);
      await reason(page).fill("Още не знам");
      await page.reload();
      await expect(toPublish(page)).toBeVisible();
      await page.goto("/privacy");
      expect(app.database.reviews[0].decision).toBeNull();

      await open(page, link);
      await toPublish(page).click();
      await expect(decided(page, "публикувано")).toBeVisible();
    });

    for (const verdict of ["публикувано", "отказано"] as const) {
      test(`no request carries the code as Referer: ${verdict}`, async ({
        app,
        context,
        page,
      }) => {
        const link = await addEvent(app);
        const code = new URL(link).searchParams.get("code")!;
        const requests: Request[] = [];
        context.on("request", (request) => requests.push(request));
        await open(page, link);

        await (verdict === "отказано" ? toRefuse : toPublish)(page).click();
        await expect(decided(page, verdict)).toBeVisible();
        await page.reload();
        await expect(decided(page, verdict)).toBeVisible();
        if (verdict === "публикувано") {
          await page
            .getByRole("link", { name: "Вижте страницата на събитието" })
            .click();
          await expect(page).toHaveURL(`${app.siteUrl}events/${ID}`);
        }

        const origin = new URL(app.siteUrl).origin;
        const sent = await Promise.all(
          requests.map(async (request) => ({
            method: request.method(),
            path: new URL(request.url()).pathname,
            headers: await request.allHeaders(),
          })),
        );
        for (const { path, headers } of sent) {
          expect(headers.referer ?? "", path).not.toContain(code);
        }
        // The page's own requests are among them, and still say where from.
        expect(sent.map(({ headers }) => headers.referer)).toContain(
          `${origin}/`,
        );
        const decisions = sent.filter(({ method }) => method === "POST");
        expect(decisions.map(({ headers }) => headers.origin)).toEqual([
          origin,
        ]);
      });
    }

    test("reloading after a decision sends nothing", async ({ app, page }) => {
      await open(page, await addEvent(app));
      await toPublish(page).click();
      await expect(decided(page, "публикувано")).toBeVisible();

      await page.reload();

      await expect(decided(page, "публикувано")).toBeVisible();
      expect(verdicts(app)).toHaveLength(1);
    });

    test("tapping twice decides once", async ({ app, page }) => {
      await open(page, await addEvent(app));

      await toPublish(page).dblclick();

      await expect(decided(page, "публикувано")).toBeVisible();
      expect(app.database.emails).toHaveLength(1);
    });

    test("after a decision Back offers no other one that counts", async ({
      app,
      page,
    }) => {
      await page.goto("/privacy");
      await open(page, await addEvent(app));
      await toPublish(page).click();
      await expect(decided(page, "публикувано")).toBeVisible();

      await page.goBack();
      // Without scripts the browser may keep the page as it was.
      if (await toRefuse(page).isVisible()) {
        await toRefuse(page).click();
        await expect(decided(page, "публикувано")).toBeVisible();
      } else if (page.url().endsWith("/privacy")) {
        await page.goForward();
        await expect(decided(page, "публикувано")).toBeVisible();
      } else {
        await expect(decided(page, "публикувано")).toBeVisible();
      }

      expect(app.database.reviews[0].decision).toBe("approved");
      expect(app.database.emails).toHaveLength(1);
    });

    test("the other button on a page left open: the first decision stands", async ({
      app,
      context,
      page,
    }) => {
      const link = await addEvent(app);
      await open(page, link);
      const other = await context.newPage();
      await open(other, link);
      await toPublish(other).click();
      await expect(decided(other, "публикувано")).toBeVisible();

      await toRefuse(page).click();

      await expect(decided(page, "публикувано")).toBeFocused();
      await expect(page.getByText("Първото решение остава")).toBeVisible();
      expect(app.database.emails).toHaveLength(1);
    });

    test("a failure keeps the reason, and trying again works", async ({
      app,
      page,
    }) => {
      await open(page, await addEvent(app));
      await reason(page).fill("За възрастни");
      app.database.answerWith((_request, response) => {
        response.statusCode = 500;
        response.end();
      });
      await toRefuse(page).click();
      await expect(notice(page, /Не можем да потвърдим/)).toBeFocused();
      await expect(notice(page, /Не можем да потвърдим/)).toBeInViewport();
      await expect(reason(page)).toHaveValue("За възрастни");

      app.database.answerWithRows([]);
      await toRefuse(page).click();
      await expect(decided(page, "отказано")).toBeFocused();
      expect(app.database.reviews[0].refusal_reason).toBe("За възрастни");
    });

    test("an event that ends while the page is open can only be refused", async ({
      app,
      page,
    }) => {
      await open(page, await addEvent(app));
      app.database.reviews[0].is_over = true;

      await toPublish(page).click();

      await expect(notice(page, /Всички дати .* са минали/)).toBeFocused();
      await expect(toPublish(page)).toHaveCount(0);
      // Another answer doesn't bring the button back.
      await reason(page).fill("ж".repeat(501));
      await toRefuse(page).click();
      await expect(reason(page)).toBeFocused();
      await expect(toPublish(page)).toHaveCount(0);
      await reason(page).fill("");
      await toRefuse(page).click();
      await expect(decided(page, "отказано")).toBeFocused();
    });
  });
}

test("while an answer is awaited the buttons are off", async ({
  app,
  page,
}) => {
  await openWithScripts(page, await addEvent(app));
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(/review-event\/.*\.data/, async (route) => {
    await released;
    await route.continue();
  });

  await toPublish(page).click();
  await expect(toPublish(page)).toBeDisabled();
  await expect(toRefuse(page)).toBeDisabled();
  release();

  await expect(decided(page, "публикувано")).toBeFocused();
  expect(verdicts(app)).toHaveLength(1);
});

test("without a connection the reason stays, and trying again works", async ({
  app,
  context,
  page,
}) => {
  await openWithScripts(page, await addEvent(app));
  await reason(page).fill("За възрастни");
  await context.setOffline(true);

  await toRefuse(page).click();
  await expect(notice(page, /Не получихме отговор/)).toBeFocused();
  await expect(reason(page)).toHaveValue("За възрастни");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Ателие за маски",
  );

  await context.setOffline(false);
  await toRefuse(page).click();
  await expect(decided(page, "отказано")).toBeFocused();
  expect(app.database.reviews[0].refusal_reason).toBe("За възрастни");
});

test("when the answer gets lost, the link shows what was decided", async ({
  app,
  page,
}) => {
  const link = await addEvent(app);
  await openWithScripts(page, link);
  await page.route(/review-event\/.*\.data/, async (route) => {
    await route.fetch({ maxRedirects: 0 });
    await route.abort();
  });
  await toPublish(page).click();
  await expect(notice(page, /Не получихме отговор/)).toBeFocused();

  await page.goto(link);

  await expect(decided(page, "публикувано")).toBeVisible();
  expect(verdicts(app)).toHaveLength(1);
});

test("far too long a reason stays in its field", async ({ app, page }) => {
  await openWithScripts(page, await addEvent(app));
  await reason(page).fill("ж".repeat(12_000));

  await toRefuse(page).click();

  await expect(reason(page)).toBeFocused();
  await expect(reason(page)).toHaveAccessibleDescription(/Съкратете причината/);
  await expect(reason(page)).toHaveValue("ж".repeat(12_000));
});

test("the page tells other sites nothing, and keeps nothing in the browser", async ({
  app,
  context,
  page,
}) => {
  const link = await addEvent(app);
  const code = new URL(link).searchParams.get("code")!;
  const asked: Record<string, string>[] = [];
  await context.route("https://example.test/", async (route) => {
    asked.push(await route.request().allHeaders());
    await route.fulfill({ body: "x" });
  });
  await openWithScripts(page, link);

  const opened = page.waitForEvent("popup");
  await page.getByRole("link", { name: /Към сайта на организатора/ }).click();
  const outside = await opened;
  await outside.waitForLoadState();

  expect(asked).toHaveLength(1);
  expect(asked[0].referer).toBeUndefined();
  expect(await outside.evaluate("document.referrer")).toBe("");
  expect(await outside.evaluate("window.opener")).toBeNull();
  const kept = await page.evaluate(
    "JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, history.state])",
  );
  expect(kept).not.toContain(code);
  expect(kept).not.toContain("example.test");
});

const LONG_WORD = "Ж".repeat(115);

for (const width of [320, 390]) {
  test.describe(`on a screen ${width} pixels wide`, () => {
    test.use({ viewport: { width, height: 700 } });

    /** Nothing sticks out, and what is tapped is large enough. */
    async function expectToFit(page: Page) {
      expect(
        await page.evaluate("document.documentElement.scrollWidth"),
      ).toBeLessThanOrEqual(width);
      for (const control of await page
        .locator("main :is(textarea, button, a)")
        .all()) {
        const place = (await control.boundingBox())!;
        expect(place.x).toBeGreaterThanOrEqual(0);
        expect(place.x + place.width).toBeLessThanOrEqual(width);
      }
      for (const button of await page.locator("main button").all()) {
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
    }

    test("choosing fits, and the two buttons are far apart", async ({
      app,
      page,
    }) => {
      const link = await addEvent(app, {
        title: LONG_WORD,
        description: `https://example.test/${"x".repeat(300)}`,
        contact_email: `${"x".repeat(200)}@example.test`,
      });
      await openWithScripts(page, link);

      await expectToFit(page);
      const publish = (await toPublish(page).boundingBox())!;
      const refuse = (await toRefuse(page).boundingBox())!;
      expect(refuse.y - (publish.y + publish.height)).toBeGreaterThan(150);

      await reason(page).fill(LONG_WORD.repeat(5));
      await toRefuse(page).click();
      await expect(reason(page)).toBeFocused();
      await expectToFit(page);
    });

    test("a decision fits, with a long reason", async ({ app, page }) => {
      const link = await addEvent(app, {
        title: LONG_WORD,
        decision: "refused",
        refusal_reason: LONG_WORD.repeat(4),
      });
      await page.goto(link);

      await expect(decided(page, "отказано")).toBeVisible();
      await expectToFit(page);
    });
  });
}

test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("an event that is checked stays in one column", async ({ app, page }) => {
    await page.goto(await addEvent(app));

    const article = page.getByRole("article");
    const title = (await article.getByRole("heading", { level: 1 }).boundingBox())!;
    const day = (await article.getByRole("heading", { level: 3 }).boundingBox())!;
    expect(day.y).toBeGreaterThan(title.y + title.height);
    expect(day.x).toBeLessThan(title.x + title.width);
    await expect(
      article.getByRole("link", { name: "Към сайта на организатора" }),
    ).toHaveCount(1);
  });
});
