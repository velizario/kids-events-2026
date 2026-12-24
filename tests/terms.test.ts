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

test("Reading the terms: who runs the site, what counts and how to report", async () => {
  const { status, page } = await open("/terms");
  expect(status).toBe(200);
  expect(page.querySelector("title")!.text).toBe(
    "Условия за ползване | Детски събития в София",
  );
  const text = page.querySelector("main")!.text;
  for (const part of [
    "Последна промяна: 24 декември 2026 г.",
    RESPONSIBLE_NAME,
    CONTACT_EMAIL,
    "Вярно е това, което пише на страницата на организатора",
    "Съобщете за грешка",
  ]) {
    expect(text).toContain(part);
  }
});

test("Organiser reads the terms: what is accepted, the price and who answers", async () => {
  const text = (await open("/terms")).page.querySelector("main")!.text;
  for (const part of [
    "за деца до 12 години",
    "Изпращането е безплатно",
    "да откажем, да съкратим или да скрием",
    "Вие отговаряте данните да са верни",
  ]) {
    expect(text).toContain(part);
  }
});

test.each(["/", "/submit-event"])("%s leads to terms and privacy", async (path) => {
  const { page } = await open(path);
  expect(page.querySelector('a[href="/terms"]')!.text).toContain("словия");
  expect(page.querySelector('a[href="/privacy"]')).not.toBeNull();
});
