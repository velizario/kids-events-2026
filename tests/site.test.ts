import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";

import { startStandInDatabase } from "./stand-in-database";

// Runs the real app in Cloudflare's local runtime, against a stand-in database
// without events, so these tests never leave this machine.
let database: Awaited<ReturnType<typeof startStandInDatabase>>;
let server: ViteDevServer;
let siteUrl: string;

beforeAll(async () => {
  database = await startStandInDatabase();
  process.env.CLOUDFLARE_INCLUDE_PROCESS_ENV = "true";
  process.env.SUPABASE_URL = database.url;
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-key";

  server = await createServer({
    server: { host: "127.0.0.1", port: 0 },
    logLevel: "error",
  });
  await server.listen();
  siteUrl = server.resolvedUrls!.local[0];
}, 60_000);

afterAll(async () => {
  await server?.close();
  await database?.stop();
});

test("the home page is rendered on the server in Bulgarian", async () => {
  const response = await fetch(siteUrl);
  const html = await response.text();

  expect(response.status).toBe(200);
  expect(html).toContain('<html lang="bg">');
  expect(html).toContain("Детски събития в София</h1>");
}, 30_000);

test("an unknown address answers with a 404 page", async () => {
  const response = await fetch(new URL("/nyama-takava", siteUrl));

  expect(response.status).toBe(404);
  expect(await response.text()).toContain("Страницата не е намерена");
}, 30_000);

test("the 404 page has a title and a link to the home page", async () => {
  const response = await fetch(new URL("/nyama-takava", siteUrl));
  const html = await response.text();

  expect(html).toContain(
    "<title>Страницата не е намерена | Детски събития в София</title>",
  );
  expect(html).toMatch(/<a [^>]*href="\/"[^>]*>Към началото<\/a>/);
}, 30_000);

test("the health check reports a database that can't be reached", async () => {
  const response = await database.whileUnreachable(() =>
    fetch(new URL("/health", siteUrl)),
  );

  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    site: "ok",
    database: "unavailable",
  });
}, 30_000);
