import { type HTMLElement, parse } from "node-html-parser";
import { afterAll, beforeAll, expect, test } from "vitest";

import { CONTACT_EMAIL, RESPONSIBLE_NAME } from "../app/texts/privacy-bg";
import { startApp } from "./app-server";

// What the server sends is what a visitor without scripts reads. Other pages
// link to the notice: see tests/terms.test.ts.
let app: Awaited<ReturnType<typeof startApp>>;
let status: number;
let page: HTMLElement;

async function openNotice() {
  const response = await fetch(new URL("/privacy", app.siteUrl));
  status = response.status;
  page = parse(await response.text());
}

beforeAll(async () => {
  app = await startApp();
  await openNotice();
}, 60_000);

afterAll(() => app?.stop());

const headings = () => page.querySelectorAll("main h2").map(({ text }) => text);

test("anyone can open the notice", () => {
  expect(status).toBe(200);
  expect(page.querySelector("h1")!.text).toBe("Лични данни");
  expect(app.database.calls).toEqual([]);
});

test("the responsible person and how to reach them are named", () => {
  expect(RESPONSIBLE_NAME).toMatch(/^\S+ \S+/);
  expect(CONTACT_EMAIL).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  const main = page.querySelector("main")!;
  expect(main.text).toContain(RESPONSIBLE_NAME);
  expect(main.querySelector(`a[href="mailto:${CONTACT_EMAIL}"]`)!.text).toBe(
    CONTACT_EMAIL,
  );
});

// The last test: it starts the site again, with accounts.
test("the part about accounts is there only when accounts are on", async () => {
  const aboutAccounts = [
    "Ако си направите профил за организатор",
    "Ако спрем събитията от вашия имейл",
  ];
  for (const heading of aboutAccounts) {
    expect(headings()).not.toContain(heading);
  }

  await app.stop();
  app = await startApp({ hasAccounts: true });
  await openNotice();

  expect(headings()).toEqual(expect.arrayContaining(aboutAccounts));
}, 60_000);
