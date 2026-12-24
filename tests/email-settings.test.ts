import { describe, expect, test } from "vitest";

import { parseEmailSettings } from "../app/domain/email-settings";
import { isReviewCode, reviewLink } from "../app/lib/review-link.server";

const KEY = "made-up-key-of-the-site-0123456789";
const COMPLETE = {
  SITE_KEY: KEY,
  SITE_URL: "https://events.example.test",
  RESEND_API_KEY: "re_made_up",
  EMAIL_FROM: "events@example.test",
  ADMIN_EMAIL: "admin@example.test",
};

describe("email settings", () => {
  test("complete: all are there, and emails go to Resend", () => {
    expect(parseEmailSettings(COMPLETE)).toEqual({
      settings: {
        siteKey: KEY,
        siteUrl: "https://events.example.test",
        apiKey: "re_made_up",
        from: "events@example.test",
        adminEmail: "admin@example.test",
        apiUrl: "https://api.resend.com/emails",
      },
      wrong: [],
    });
  });

  test("another email service can be named", () => {
    const EMAIL_API_URL = "http://localhost:5173/__inbox/emails";

    expect(
      parseEmailSettings({ ...COMPLETE, EMAIL_API_URL }).settings?.apiUrl,
    ).toBe(EMAIL_API_URL);
  });

  test.each([{}, { SITE_KEY: "", ADMIN_EMAIL: " ", SUPABASE_URL: "x" }])(
    "none: nothing is wrong, and there are no settings",
    (values) => {
      expect(parseEmailSettings(values)).toEqual({ settings: null, wrong: [] });
    },
  );

  test.each(Object.keys(COMPLETE))("without %s there are none", (name) => {
    expect(parseEmailSettings({ ...COMPLETE, [name]: " " })).toEqual({
      settings: null,
      wrong: [name],
    });
  });

  const OFF = Object.fromEntries(
    Object.keys(COMPLETE).map((name) => [name, "off"]),
  );

  test.each([OFF, { ...OFF, SITE_KEY: "", ADMIN_EMAIL: undefined }])(
    "switched off with `off`: nothing is wrong, and there are no settings",
    (values) => {
      expect(parseEmailSettings(values)).toEqual({ settings: null, wrong: [] });
    },
  );

  test.each(Object.keys(COMPLETE))("`off` for only %s: it is missing", (name) => {
    expect(parseEmailSettings({ ...COMPLETE, [name]: "off" })).toEqual({
      settings: null,
      wrong: [name],
    });
  });

  test.each(["OFF", " off", "off\n"])("%j doesn't switch off", (value) => {
    expect(parseEmailSettings({ ADMIN_EMAIL: value }).wrong).toContain(
      "ADMIN_EMAIL",
    );
  });

  test("everything that is missing is named at once", () => {
    expect(parseEmailSettings({ SITE_KEY: KEY }).wrong).toEqual([
      "SITE_URL",
      "RESEND_API_KEY",
      "EMAIL_FROM",
      "ADMIN_EMAIL",
    ]);
  });

  test.each([
    ["SITE_KEY", "x".repeat(31)],
    ["SITE_KEY", `${KEY}\n`],
    ["SITE_URL", "events.example.test"],
    ["SITE_URL", "http://events.example.test"],
    ["SITE_URL", "http://localhost.example.test"],
    ["SITE_URL", "ftp://localhost"],
    ["SITE_URL", "https://events.example.test/page"],
    ["SITE_URL", "https://events.example.test/?a=1"],
    ["SITE_URL", "https://user@events.example.test"],
    ["RESEND_API_KEY", "re_made\nup"],
    ["RESEND_API_KEY", "ключ"],
    ["EMAIL_FROM", "Name <events@example.test>"],
    ["EMAIL_FROM", "events"],
    ["EMAIL_FROM", "events@example..test"],
    ["ADMIN_EMAIL", "admin@example"],
    ["ADMIN_EMAIL", "\u0430dmin@example.test"],
    ["ADMIN_EMAIL", "a@example.test, b@example.test"],
    ["EMAIL_API_URL", "http://api.example.test/emails"],
    ["EMAIL_API_URL", "emails"],
  ])("a wrong %s is named: %j", (name, value) => {
    expect(parseEmailSettings({ ...COMPLETE, [name]: value })).toEqual({
      settings: null,
      wrong: [name],
    });
  });

  test.each([
    ["https://events.example.test/", "https://events.example.test"],
    ["http://localhost:5173", "http://localhost:5173"],
    ["http://127.0.0.1:5173/", "http://127.0.0.1:5173"],
  ])("the address %s is taken as %s", (value, siteUrl) => {
    expect(
      parseEmailSettings({ ...COMPLETE, SITE_URL: value }).settings?.siteUrl,
    ).toBe(siteUrl);
  });
});

describe("the link for deciding", () => {
  const EVENT = "5eed0000-0000-4000-8000-000000000001";
  const OTHER_EVENT = "5eed0000-0000-4000-8000-000000000002";
  const OTHER_KEY = "another-made-up-key-0123456789-012";
  const SITE = { siteKey: KEY, siteUrl: "https://events.example.test" };

  const codeFor = async (eventId: string, siteKey = KEY) => {
    const link = await reviewLink({ ...SITE, siteKey }, eventId);
    return new URL(link).searchParams.get("code")!;
  };

  test("leads to the event's page with a code that is always the same", async () => {
    // Worked out apart from the site, with `openssl dgst -sha256 -hmac`.
    expect(await reviewLink(SITE, EVENT)).toBe(
      `https://events.example.test/review-event/${EVENT}?code=5nJnOw_EsKU_J4ETZb-y0TJFnkkYHnuzb7COBrH9Yjg`,
    );
    expect(await isReviewCode(KEY, EVENT, await codeFor(EVENT))).toBe(true);
  });

  test("the code of another event or key is refused", async () => {
    expect(await isReviewCode(KEY, EVENT, await codeFor(OTHER_EVENT))).toBe(
      false,
    );
    expect(
      await isReviewCode(KEY, EVENT, await codeFor(EVENT, OTHER_KEY)),
    ).toBe(false);
  });

  test("a changed character anywhere is refused", async () => {
    const code = await codeFor(EVENT);
    for (let index = 0; index < code.length; index++) {
      for (const other of "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_") {
        if (other === code[index]) continue;
        const changed = code.slice(0, index) + other + code.slice(index + 1);
        if (await isReviewCode(KEY, EVENT, changed)) {
          expect.fail(`accepted with ${other} at ${index}`);
        }
      }
    }
  });

  test("a code of any other length or form is refused without an error", async () => {
    const code = await codeFor(EVENT);
    for (const wrong of [
      "",
      code.slice(0, -1),
      code.slice(1),
      `${code}A`,
      `${code}=`,
      ` ${code}`,
      `${code}\n`,
      code + code,
      "=".repeat(43),
      "ж".repeat(43),
      "\0",
      "A".repeat(100_000),
    ]) {
      expect(await isReviewCode(KEY, EVENT, wrong)).toBe(false);
    }
  });
});
