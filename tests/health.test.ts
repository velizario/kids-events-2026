import { createServer as createHttpServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { createLogger, createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

import { safePort } from "./safe-port";

// Runs the real app against a small stand-in for the database on this machine.
// Each test decides how the stand-in answers.
let answer: RequestListener;
const database = createHttpServer((request, response) =>
  answer(request, response),
);

let server: ViteDevServer;
let healthUrl: URL;
let logged: string[] = [];

beforeAll(async () => {
  await new Promise<void>((resolve) =>
    database.listen(0, "127.0.0.1", resolve),
  );
  const { port } = database.address() as AddressInfo;
  process.env.CLOUDFLARE_INCLUDE_PROCESS_ENV = "true";
  process.env.SUPABASE_URL = `http://127.0.0.1:${port}`;
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-key";

  const logger = createLogger("info");
  logger.info = logger.warn = logger.error = (message) => {
    logged.push(message);
  };

  server = await createServer({
    server: { host: "127.0.0.1", port: await safePort() },
    customLogger: logger,
  });
  await server.listen();
  healthUrl = new URL("/health", server.resolvedUrls!.local[0]);
}, 60_000);

beforeEach(() => {
  logged = [];
});

afterAll(async () => {
  await server?.close();
  database.closeAllConnections();
  await new Promise((resolve) => database.close(resolve));
});

test("the health check reports a database that answers", async () => {
  answer = (_request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.end("true");
  };

  const response = await fetch(healthUrl);

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ site: "ok", database: "ok" });
}, 30_000);

test("the health check gives up on a database that never replies", async () => {
  answer = () => {};

  const response = await fetch(healthUrl, {
    signal: AbortSignal.timeout(10_000),
  });

  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    site: "ok",
    database: "unavailable",
  });
}, 30_000);

test("a failed health check logs the cause with a request ID", async () => {
  answer = (_request, response) => {
    response.statusCode = 404;
    response.setHeader("Content-Type", "application/json");
    response.end(
      JSON.stringify({ code: "PGRST202", message: "Function not found" }),
    );
  };

  const response = await fetch(healthUrl, {
    headers: { "cf-ray": "test-ray-1" },
  });

  expect(response.status).toBe(503);
  await expect
    .poll(() => logged.join("\n"), { timeout: 5_000 })
    .toContain(
      JSON.stringify({
        event: "health_check_failed",
        requestId: "test-ray-1",
        code: "PGRST202",
        reason: "Function not found",
      }),
    );
}, 30_000);
