import { afterAll, beforeAll, expect, test } from "vitest";

import { startApp } from "./app-server";
import { startBrowser } from "./organiser-browser";

// A site without the setting for accounts.
let app: Awaited<ReturnType<typeof startApp>>;
beforeAll(async () => {
  app = await startApp();
}, 60_000);
afterAll(() => app?.stop());

test("Not set up: the pages for accounts don't exist", async () => {
  const browser = startBrowser(app.siteUrl);
  browser.cookies.set("__Host-organiser", "left-over");
  for (const path of [
    "/sign-in",
    "/sign-out",
    "/my-events",
    "/delete-account",
    "/delete-account/done",
    "/admin",
    "/admin/events/5eed0000-0000-4000-8000-000000000001",
  ]) {
    expect((await browser.open(path)).status, path).toBe(404);
  }
  for (const path of [
    "/sign-in",
    "/sign-out",
    "/delete-account",
    "/admin",
    "/admin/events/5eed0000-0000-4000-8000-000000000001",
  ]) {
    const sent = await browser.send(path, { email: "ana@example.test" });
    expect(sent.status, path).toBe(404);
  }
  expect(app.database.calls).toEqual([]);
});

test("Not set up: no page mentions accounts", async () => {
  const browser = startBrowser(app.siteUrl);
  for (const path of ["/", "/submit-event", "/submit-event/sent"]) {
    const { status, page, headers } = await browser.open(path);
    expect(status, path).toBe(200);
    expect(
      page.querySelectorAll('a[href="/sign-in"], a[href="/my-events"]'),
      path,
    ).toEqual([]);
    expect(headers.get("cache-control"), path).toBeNull();
  }
});
