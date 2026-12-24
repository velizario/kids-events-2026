import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

import { accountNotices, accountTexts } from "../app/texts/accounts-bg";
import { startApp } from "./app-server";
import { type Browser, signIn, startBrowser } from "./organiser-browser";

let app: Awaited<ReturnType<typeof startApp>>;
let browser: Browser;
const EMAIL = "ana@example.test";
const COOKIE = "__Host-organiser";
const DELETE = "/rest/v1/rpc/delete_my_account";

beforeAll(async () => {
  app = await startApp({ hasAccounts: true });
}, 60_000);
beforeEach(async () => {
  app.reset();
  browser = startBrowser(app.siteUrl);
  await signIn(browser, app.database.accounts, EMAIL);
});
afterAll(() => app?.stop());

const deletions = () =>
  app.database.calls.filter(({ path }) => path === DELETE).length;

test("the page says what goes and what stays, and changes nothing", async () => {
  const events = await browser.open("/my-events");
  expect(events.page.querySelector('a[href="/delete-account"]')).not.toBeNull();

  const { status, page, headers } = await browser.open("/delete-account");
  expect(status).toBe(200);
  expect(page.text).toContain(EMAIL);
  expect(page.text).toContain(accountTexts.deleteWhatStays);
  expect(page.querySelector('form[method="post"] button')!.text).toBe(
    accountTexts.deleteAccount,
  );
  expect(headers.get("cache-control")).toBe("no-store");
  expect(deletions()).toBe(0);
});

test("Deleting: the account is gone and the organiser is signed out", async () => {
  const { status, location } = await browser.send("/delete-account", {});
  expect([status, location]).toEqual([303, "/delete-account/done"]);
  expect(deletions()).toBe(1);
  expect(browser.cookies.has(COOKIE)).toBe(false);

  const done = await browser.open("/delete-account/done");
  expect(done.status).toBe(200);
  expect(done.page.querySelector("h1")!.text).toBe(accountTexts.deletedTitle);
  expect((await browser.open("/my-events")).location).toBe("/sign-in");
});

test("Another site can't delete the account", async () => {
  const { status } = await browser.send(
    "/delete-account",
    {},
    { Origin: "https://other.example" },
  );
  expect(status).toBe(400);
  expect(deletions()).toBe(0);
});

test("Someone else: a visitor is led to signing in", async () => {
  const visitor = startBrowser(app.siteUrl);
  expect((await visitor.open("/delete-account")).location).toBe("/sign-in");
  expect((await visitor.send("/delete-account", {})).location).toBe("/sign-in");
  expect(deletions()).toBe(0);
});

test("a session that ended elsewhere deletes nothing", async () => {
  app.database.accounts.endAll();
  const { location } = await browser.send("/delete-account", {});
  expect(location).toBe("/sign-in");
  expect(browser.cookies.has(COOKIE)).toBe(false);
});

test("the database can't be reached: the page says so, and one can try again", async () => {
  const { status, page } = await app.database.whileUnreachable(() =>
    browser.send("/delete-account", {}),
  );
  expect(status).toBe(503);
  expect(page.text).toContain(accountNotices.notDeleted);
  expect(page.querySelector('form[method="post"] button')).not.toBeNull();
  expect(browser.cookies.has(COOKIE)).toBe(true);
  expect(app.logged.join()).toContain("account_not_deleted");
  expect(app.logged.join()).not.toContain(EMAIL);
});
