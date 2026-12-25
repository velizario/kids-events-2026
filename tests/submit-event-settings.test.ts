import { parse } from "node-html-parser";
import { afterAll, beforeAll, expect, test } from "vitest";

import { sofiaDay } from "../app/domain/event-details";
import { submissionNotices } from "../app/texts/bg";
import { startApp } from "./app-server";

// Runs the real app with an address of the database that can't be used. A
// missing address or key fails at the same place: before anything is sent.
let app: Awaited<ReturnType<typeof startApp>>;

beforeAll(async () => {
  app = await startApp({ databaseUrl: "no-address" });
}, 60_000);

afterAll(() => app?.stop());

test("with a wrong setting for the database the form isn't lost", async () => {
  const inAMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const response = await fetch(new URL("/submit-event", app.siteUrl), {
    method: "POST",
    headers: { "cf-ray": "test-ray-1" },
    body: new URLSearchParams({
      intent: "send",
      title: "Ателие за маски",
      category: "workshop",
      description: "Децата правят маски.",
      day: sofiaDay(inAMonth.toISOString()),
      start: "11:00",
      venue: "Работилница Пример",
      address: "ул. Примерна 1",
      ageMin: "4",
      organiser: "Клуб Пример",
      contactEmail: "sender@example.test",
    }),
  });
  const page = parse(await response.text());

  expect(response.status).toBe(503);
  expect(page.getElementById("notice")?.text).toBe(
    submissionNotices.notConfirmed,
  );
  expect(page.querySelector("[name=title]")?.getAttribute("value")).toBe(
    "Ателие за маски",
  );
  const failures = () =>
    app.logged.filter((line) => line.includes("submission_failed"));
  await expect.poll(failures, { timeout: 5_000 }).toHaveLength(1);
  expect(failures()[0]).toContain(
    JSON.stringify({
      event: "submission_failed",
      requestId: "test-ray-1",
      reason: "the database can't be called, maybe a setting is missing or wrong",
    }),
  );
  expect(app.logged.join("\n")).not.toMatch(/маски|example\.test/);
}, 30_000);
