import { parse } from "node-html-parser";
import { afterAll, beforeAll, expect, test } from "vitest";

import { CONTACT_EMAIL, RESPONSIBLE_NAME } from "../app/texts/privacy-bg";
import { startApp } from "./app-server";

let app: Awaited<ReturnType<typeof startApp>>;

beforeAll(async () => {
  app = await startApp();
}, 60_000);
afterAll(() => app?.stop());

async function open(path: string) {
  const response = await fetch(new URL(path, app.siteUrl));
  return { status: response.status, page: parse(await response.text()) };
}

test("anyone can open the terms, which name who runs the site", async () => {
  const { status, page } = await open("/terms");
  expect(status).toBe(200);
  const text = page.querySelector("main")!.text;
  expect(text).toContain(RESPONSIBLE_NAME);
  expect(text).toContain(CONTACT_EMAIL);
});

test.each(["/", "/submit-event"])("%s leads to terms and privacy", async (path) => {
  const { page } = await open(path);
  expect(page.querySelector('a[href="/terms"]')!.text).toContain("словия");
  expect(page.querySelector('a[href="/privacy"]')).not.toBeNull();
});
