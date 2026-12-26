import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";

import { accountNotices, accountTexts } from "../app/texts/accounts-bg";
import { fieldMistakes, texts } from "../app/texts/bg";
import { startApp } from "./app-server";
import { type Browser, signIn, startBrowser } from "./organiser-browser";

// Runs the real app with a stand-in for the database and its sign-in service.
let app: Awaited<ReturnType<typeof startApp>>;
let browser: Browser;
const EMAIL = "ana@example.test";
const COOKIE = "__Host-organiser";

beforeAll(async () => {
  app = await startApp({ hasAccounts: true });
}, 60_000);
beforeEach(() => {
  app.reset();
  browser = startBrowser(app.siteUrl);
});
afterEach(() => {
  // Neither the address nor a code or token reaches the log.
  const log = app.logged.join("\n").replace(/"requestId":"[^"]*"/g, "");
  expect(log).not.toMatch(/example\.test|\b\d{8}\b|eyJ/);
});
afterAll(() => app?.stop());

const askForCode = (email = EMAIL) =>
  browser.send("/sign-in", { intent: "send-code", email });
const enter = (code: string, email = EMAIL) =>
  browser.send("/sign-in", { intent: "sign-in", email, code });
const paths = () => app.database.calls.map(({ path }) => path);
/** A code that is surely not the one that was sent. */
const otherThan = (code: string) => (code === "00000000" ? "11111111" : "00000000");

describe("signing in", () => {
  test("First time: the address, then the code", async () => {
    const start = await browser.open("/sign-in");
    expect(start.status).toBe(200);
    expect(start.page.querySelector("h1")!.text).toBe(accountTexts.signInTitle);
    const field = start.page.querySelector("input[name=email]")!;
    expect(field.getAttribute("autocomplete")).toBe("email");

    const asked = await askForCode(` ${EMAIL} `);
    expect(asked.status).toBe(200);
    expect(asked.page.text).toContain(EMAIL);
    const code = asked.page.querySelector("input[name=code]")!;
    expect(code.getAttribute("autocomplete")).toBe("one-time-code");
    expect(code.getAttribute("inputmode")).toBe("numeric");
    expect(app.database.calls).toEqual([
      { path: "/auth/v1/otp", body: { email: EMAIL, create_user: true } },
    ]);

    const digits = app.database.accounts.codeFor(EMAIL)!;
    const entered = await enter(` ${digits.slice(0, 4)} ${digits.slice(4)} `);
    expect(entered.status).toBe(303);
    expect(entered.location).toBe("/my-events");
    expect(entered.setCookies).toHaveLength(1);
    expect(entered.setCookies[0]).toMatch(
      new RegExp(
        `^${COOKIE}=[\\w-]+; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax$`,
      ),
    );
  });

  test("Opening sign-in: the star is explained and the field required", async () => {
    const steps = [
      { page: (await browser.open("/sign-in")).page, name: "email" },
      { page: (await askForCode()).page, name: "code" },
    ];
    for (const { page, name } of steps) {
      const field = page.querySelector(`input[name=${name}]:not([type=hidden])`)!;
      expect(field.getAttribute("aria-required"), name).toBe("true");
      const label = page.querySelector(`label[for=${field.id}]`)!;
      expect(label.text, name).toContain("*");
      expect(page.text, name).toContain(texts.starExplanation.after);
    }
  });

  test("someone who is signed in goes on to their events", async () => {
    await signIn(browser, app.database.accounts, EMAIL);
    expect((await browser.open("/sign-in")).location).toBe("/my-events");
  });

  test.each([
    ["wrong", (code: string) => otherThan(code), true],
    ["too short", (code: string) => code.slice(3), false],
    ["words", () => "код", false],
    ["empty", () => "", false],
  ])("Wrong code: %s", async (_, change, isAsked) => {
    await askForCode();
    const code = app.database.accounts.codeFor(EMAIL)!;

    const { status, page, setCookies } = await enter(change(code));

    expect(status).toBe(422);
    expect(page.text).toContain(accountNotices.wrongCode);
    expect(
      page.querySelector("form input[type=hidden][name=email]")!.getAttribute("value"),
    ).toBe(EMAIL);
    expect(setCookies).toEqual([]);
    expect(paths().includes("/auth/v1/verify")).toBe(isAsked);
    expect((await enter(code)).location).toBe("/my-events");
    // A code works once, also in another browser.
    browser = startBrowser(app.siteUrl);
    expect((await enter(code)).status).toBe(422);
  });

  test.each([
    ["", fieldMistakes.contactEmail.missing],
    ["ana", fieldMistakes.contactEmail.invalid],
    ["\u0430na@example.test", fieldMistakes.contactEmail.notLatin],
  ])("Not an email address: %j", async (typed, mistake) => {
    const { status, page } = await askForCode(typed);

    expect(status).toBe(422);
    expect(page.text).toContain(mistake);
    const field = page.querySelector("input[name=email]")!;
    expect(field.getAttribute("value")).toBe(typed);
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(app.database.calls).toEqual([]);
  });

  test("a changed request without an address asks for it", async () => {
    const { status, page } = await enter("12345678", "nobody");
    expect(status).toBe(422);
    expect(page.querySelector("input[name=code]")).toBeNull();
    expect(app.database.calls).toEqual([]);
  });

  test("the sign-in service refuses the address", async () => {
    app.database.accounts.refuseWith(400, "email_address_invalid");
    const { status, page } = await askForCode();
    expect(status).toBe(422);
    expect(page.text).toContain(accountNotices.notAccepted);
    expect(page.querySelector("input[name=code]")).toBeNull();
  });

  test("a form that is far too large has no address", async () => {
    const { status, page } = await askForCode("a".repeat(70_000));
    expect(status).toBe(422);
    expect(page.text).toContain(fieldMistakes.contactEmail.invalid);
  });
});

test("Trying an address: nobody learns who has an account", async () => {
  await signIn(startBrowser(app.siteUrl), app.database.accounts, EMAIL);

  const known = await askForCode();
  const unknown = await askForCode("eva@example.test");

  expect(known.status).toBe(unknown.status);
  expect(known.page.querySelector("main")!.toString()).toBe(
    unknown.page.querySelector("main")!.toString().replaceAll("eva@", "ana@"),
  );
});

describe("too many tries, or no answer", () => {
  test("Asking again at once: one has to wait, and an earlier code can be typed", async () => {
    app.database.accounts.refuseWith(429, "over_email_send_rate_limit");
    const { status, page } = await askForCode();
    expect(status).toBe(429);
    expect(app.logged.join()).toContain(
      '"event":"code_not_sent"',
    );
    expect(app.logged.join()).toContain("over_email_send_rate_limit");
    expect(page.text).toContain(accountNotices.askedTooOften);
    expect(page.querySelector("input[name=code]")).not.toBeNull();
  });

  test("too many tries with codes", async () => {
    app.database.accounts.refuseWith(429, "over_request_rate_limit");
    const { status, page } = await enter("12345678");
    expect(status).toBe(429);
    expect(app.logged.join()).toContain("over_request_rate_limit");
    expect(page.text).toContain(accountNotices.triedTooOften);
  });

  test.each([
    ["can't be reached", null],
    ["fails", 500],
    ["refuses the site's key", 401],
  ])("Sign-in service %s", async (_, refusal) => {
    const both = async () => [await askForCode(), await enter("12345678")];
    if (refusal) app.database.accounts.refuseWith(refusal, "Some ana@example.test");
    const [asked, entered] = refusal
      ? await both()
      : await app.database.whileUnreachable(both);

    expect(asked.status).toBe(503);
    expect(asked.page.text).toContain(accountNotices.codeNotSent);
    expect(
      asked.page.querySelector("input[name=email]")!.getAttribute("value"),
    ).toBe(EMAIL);
    expect(entered.status).toBe(503);
    expect(entered.page.text).toContain(accountNotices.codeNotChecked);
    expect(
      entered.page.querySelector("input[name=code]")!.getAttribute("value"),
    ).toBe("12345678");
    const entries = app.logged
      .filter((line) => line.startsWith("{"))
      .map((line) => JSON.parse(line));
    expect(entries).toMatchObject([
      { event: "code_not_sent", ...(refusal && { status: refusal }) },
      { event: "code_not_checked", ...(refusal && { status: refusal }) },
    ]);
  });
});

describe("the session", () => {
  test("pages about an account are never stored", async () => {
    const answers = [
      await browser.open("/sign-in"),
      await askForCode(),
      await signIn(browser, app.database.accounts, EMAIL),
      await browser.open("/sign-in"),
      await browser.send("/sign-out", {}),
    ];
    for (const { headers } of answers) {
      expect(headers.get("cache-control")).toBe("no-store");
    }
  });

  test("is renewed when it is about to run out, and lasts on", async () => {
    app.database.accounts.setLifetime(10);
    await signIn(browser, app.database.accounts, EMAIL);
    const first = browser.cookies.get(COOKIE);
    app.database.accounts.setLifetime(3600);

    const renewed = await browser.open("/sign-in");
    expect(renewed.location).toBe("/my-events");
    expect(renewed.setCookies).toHaveLength(1);
    expect(browser.cookies.get(COOKIE)).not.toBe(first);

    app.database.calls.length = 0;
    expect((await browser.open("/sign-in")).setCookies).toEqual([]);
    expect(app.database.calls).toEqual([]);
  });

  test("that can't be renewed any more is removed", async () => {
    app.database.accounts.setLifetime(10);
    await signIn(browser, app.database.accounts, EMAIL);
    app.database.accounts.endAll();

    const { status, page } = await browser.open("/sign-in");
    expect(status).toBe(200);
    expect(page.querySelector("input[name=email]")).not.toBeNull();
    expect(browser.cookies.has(COOKIE)).toBe(false);
  });

  test("stays while the service can't be reached", async () => {
    app.database.accounts.setLifetime(10);
    await signIn(browser, app.database.accounts, EMAIL);
    await app.database.whileUnreachable(() => browser.open("/sign-in"));
    expect(browser.cookies.has(COOKIE)).toBe(true);
    expect((await browser.open("/sign-in")).location).toBe("/my-events");
  });

  test.each(["", "x", "e30", "bnVsbA", "%"])(
    "a cookie that isn't one is removed: %j",
    async (value) => {
      browser.cookies.set(COOKIE, value);
      expect((await browser.open("/sign-in")).status).toBe(200);
      expect(browser.cookies.has(COOKIE)).toBe(false);
      expect(app.database.calls).toEqual([]);
    },
  );

  test("Signing out ends it here and at the service", async () => {
    await signIn(browser, app.database.accounts, EMAIL);
    const { status, location } = await browser.send("/sign-out", {});
    expect([status, location]).toEqual([303, "/"]);
    expect(browser.cookies.has(COOKIE)).toBe(false);
    expect(app.database.accounts.count()).toBe(0);
    // Without a session it is as good as done.
    expect((await browser.send("/sign-out", {})).location).toBe("/");
    expect((await browser.open("/sign-out")).location).toBe("/");
  });

  test("Signing out works here also when the service can't be reached", async () => {
    await signIn(browser, app.database.accounts, EMAIL);
    await app.database.whileUnreachable(() => browser.send("/sign-out", {}));
    expect(browser.cookies.has(COOKIE)).toBe(false);
    expect(app.logged.join()).toContain("sign_out_failed");
  });

  test("Another site can't sign anybody out", async () => {
    await signIn(browser, app.database.accounts, EMAIL);
    const { status } = await browser.send(
      "/sign-out",
      {},
      { Origin: "https://other.example" },
    );
    expect(status).toBe(400);
    expect(app.database.accounts.count()).toBe(1);
  });
});
