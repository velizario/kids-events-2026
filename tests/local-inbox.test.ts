import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import { parseEnv } from "node:util";

import { parse } from "node-html-parser";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { parseEmailSettings } from "../app/domain/email-settings";
import { answerInbox, LOCAL_API_KEY } from "../scripts/local-inbox";
import { startApp } from "./app-server";

// The inbox of the real development server.
let app: Awaited<ReturnType<typeof startApp>>;
let inbox: string;

beforeAll(async () => {
  app = await startApp();
  inbox = `${app.siteUrl}__inbox`;
}, 60_000);

afterAll(() => app?.stop());

const EMAIL = {
  from: "Детски събития <events@example.test>",
  to: ["admin@example.test"],
  reply_to: "contact@example.test",
  subject: "Ново събитие",
  text: "Прегледайте:\nhttps://events.example.test/1?a=1&b=2",
  html: '<!DOCTYPE html><html><head></head><body><a href="https://events.example.test/1">Преглед</a></body></html>',
};

/** Hands over an email as the site does. */
async function post(
  changes: Record<string, unknown> = {},
  { key = LOCAL_API_KEY, id = randomUUID() as string } = {},
) {
  const response = await fetch(`${inbox}/emails`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "Idempotency-Key": id,
    },
    body: JSON.stringify({ ...EMAIL, ...changes }),
  });
  return { status: response.status, body: await response.json() };
}

async function open() {
  const response = await fetch(inbox);
  const page = parse(await response.text());
  return { response, page, emails: page.querySelectorAll("details") };
}

const subjects = async () =>
  (await open()).emails.map((email) => email.querySelector("summary")!.text);

describe("the inbox", () => {
  test("lists a posted email, which can be opened", async () => {
    const { status, body } = await post();

    expect(status).toBe(200);
    expect(body).toEqual({ id: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    const { response, emails } = await open();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const [email] = emails;
    expect(email.querySelector("summary")!.text).toContain("Ново събитие");
    for (const detail of [
      "Детски събития <events@example.test>",
      "admin@example.test",
      "contact@example.test",
    ]) {
      expect(email.querySelector("dl")!.text).toContain(detail);
    }
    expect(email.querySelector("time")).not.toBeNull();
    expect(email.querySelector("pre")!.text).toBe(EMAIL.text);
    expect(email.querySelector("iframe")!.getAttribute("srcdoc")).toContain(
      '<a href="https://events.example.test/1">Преглед</a>',
    );
  });

  test("its HTML can open links in a new tab, and can't run scripts", async () => {
    await post({ html: '<head></head>"><script>alert(1)</script>' });

    const { response, page, emails } = await open();

    expect(response.headers.get("content-security-policy")).toBe(
      "script-src 'none'",
    );
    const frame = emails[0].querySelector("iframe")!;
    expect(frame.getAttribute("sandbox")).toBe(
      "allow-popups allow-popups-to-escape-sandbox",
    );
    expect(frame.getAttribute("srcdoc")).toContain('<base target="_blank">');
    expect(page.querySelectorAll("script")).toEqual([]);
  });

  test("page code in the other parts is shown as text", async () => {
    const code = "<img src=x onerror=alert(1)>";
    await post({ from: code, to: [code], reply_to: code, subject: code, text: code });

    const { page, emails } = await open();

    expect(page.querySelectorAll("img")).toEqual([]);
    expect(emails[0].querySelector("summary")!.text).toContain(code);
  });

  test("the newest comes first", async () => {
    await post({ subject: "Първо" });
    await post({ subject: "Второ" });

    const [first, second] = await subjects();
    expect(first).toContain("Второ");
    expect(second).toContain("Първо");
  });

  test("a repeat gets the same ID and isn't listed twice", async () => {
    const id = randomUUID();
    const first = await post({ subject: "Повторено" }, { id });
    const second = await post({ subject: "Повторено" }, { id });

    expect(second).toEqual(first);
    expect(
      (await subjects()).filter((subject) => subject.includes("Повторено")),
    ).toHaveLength(1);
  });

  test("a wrong key is refused, and nothing is kept", async () => {
    const { status } = await post({ subject: "Чуждо" }, { key: "re_wrong" });

    expect(status).toBe(401);
    expect((await subjects()).join()).not.toContain("Чуждо");
  });

  test.each([{ from: "" }, { to: [] }, { to: undefined }, { subject: null }])(
    "an email with %j is refused",
    async (changes) => {
      expect((await post(changes)).status).toBe(422);
    },
  );

  test("at most 100 emails are kept", async () => {
    for (let number = 1; number <= 101; number++) {
      await post({ subject: `Номер ${number}.` });
    }

    const kept = await subjects();
    expect(kept).toHaveLength(100);
    expect(kept[0]).toContain("Номер 101.");
    expect(kept[99]).toContain("Номер 2.");
  });

  test("another address in it is no page", async () => {
    expect((await fetch(`${inbox}/other`)).status).toBe(404);
    expect((await fetch(`${inbox}/emails`)).status).toBe(404);
  });

  test("a site that uses this machine's address under its own name is refused", async () => {
    const status = await new Promise((resolve, reject) =>
      request(inbox, { headers: { Host: "other.example.test" } }, (answer) => {
        answer.resume();
        resolve(answer.statusCode);
      })
        .on("error", reject)
        .end(),
    );

    expect(status).toBe(403);
  });

  test.each([
    ["192.0.2.7", 403],
    ["::ffff:192.0.2.7", 403],
    ["::ffff:127.0.0.1", 200],
    ["::1", 200],
  ])("a request from %s gets %i", async (address, status) => {
    const server = createServer((request, response) => {
      Object.defineProperty(request.socket, "remoteAddress", {
        value: address,
      });
      request.url = "/";
      void answerInbox()(request, response);
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address() as AddressInfo;
    try {
      expect((await fetch(`http://127.0.0.1:${port}`)).status).toBe(status);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});

describe("the settings in .env.example", () => {
  const example = parseEnv(readFileSync(".env.example", "utf8"));

  test("are complete and send emails to the inbox only", () => {
    const { settings, wrong } = parseEmailSettings(example);

    expect(wrong).toEqual([]);
    expect(settings).toMatchObject({
      siteUrl: "http://localhost:5173",
      apiUrl: "http://localhost:5173/__inbox/emails",
      apiKey: LOCAL_API_KEY,
    });
    expect(settings!.from).toMatch(/@example\.test$/);
    expect(settings!.adminEmail).toMatch(/@example\.test$/);
  });

  test("have the site's key that the sample data stores", () => {
    const [, hash] = /set_site_key\('([0-9a-f]{64})'\)/.exec(
      readFileSync("supabase/seed.sql", "utf8"),
    ) ?? [null, null];

    expect(hash).toBe(
      createHash("sha256").update(example.SITE_KEY!).digest("hex"),
    );
  });
});
