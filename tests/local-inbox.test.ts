import { randomUUID } from "node:crypto";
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

  test("a wrong key is refused, and nothing is kept", async () => {
    const { status } = await post({ subject: "Чуждо" }, { key: "re_wrong" });

    expect(status).toBe(401);
    expect((await subjects()).join()).not.toContain("Чуждо");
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
});
