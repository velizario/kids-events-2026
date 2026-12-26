import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { request } from "node:http";
import { parse } from "node-html-parser";
import { preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";

import { checkSite } from "../../scripts/check-site";
import { LOCAL_API_KEY } from "../../scripts/local-inbox";
import { safePort } from "../safe-port";
import { type EventRow, startStandInDatabase } from "../stand-in-database";

// Builds the app and serves the build, which is the only way to see what the
// built files are answered with. The development server ignores `_headers`.
let database: Awaited<ReturnType<typeof startStandInDatabase>>;
let server: PreviewServer;
let siteUrl: string;

const EVENT_ID = "5eed0000-0000-4000-8000-000000000001";
const START = "2099-01-09T08:30:00Z";

const event: EventRow = {
  event_id: EVENT_ID,
  title: "Приказка за снежното мече",
  category: "theatre",
  area: null,
  age_min: null,
  age_max: null,
  price_min: null,
  price_max: null,
  description: null,
  venue: null,
  address: null,
  organiser: null,
  organiser_url: null,
  performances: [{ starts_at: START, ends_at: null }],
  last_performance: { starts_at: START, ends_at: null },
  checked_at: null,
};

const cards = [{ ...event, day: "2099-01-09" }];

beforeAll(async () => {
  if (existsSync(".dev.vars")) {
    throw new Error(
      "Move .dev.vars away first: its values would replace the stand-in database.",
    );
  }
  database = await startStandInDatabase();
  database.answerWithRows(cards);
  database.answerWithEvents([event]);
  process.env.CLOUDFLARE_INCLUDE_PROCESS_ENV = "true";
  process.env.SUPABASE_URL = database.url;
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-key";

  // The build writes the database's address beside the Worker, and the preview
  // reads it from there, so it has to be built while the stand-in is running.
  execFileSync(
    process.execPath,
    ["node_modules/@react-router/dev/bin.cjs", "build"],
    // Vitest sets NODE_ENV to "test", which would change what is built.
    { env: { ...process.env, NODE_ENV: "production" }, stdio: "pipe" },
  );

  server = await preview({
    preview: { host: "127.0.0.1", port: await safePort() },
    logLevel: "error",
  });
  siteUrl = server.resolvedUrls!.local[0];
}, 180_000);

afterAll(async () => {
  await server?.close();
  await database?.stop();
});

async function get(path: string) {
  const response = await fetch(new URL(path, siteUrl));
  const body = await response.text();
  return { status: response.status, headers: response.headers, body };
}

/** The path of a built file that the home page names. */
async function builtFile(ending: "js" | "css") {
  const { body } = await get("/");
  return new RegExp(`"(/assets/[^"]+\\.${ending})"`).exec(body)![1];
}

test("the built site has nothing wrong", async () => {
  expect(await checkSite(siteUrl)).toEqual([]);
  // Not some other database that this machine happens to have.
  expect(database.calls).not.toEqual([]);
});

test.each(["js", "css"] as const)(
  "a %s file must not be listed and can be kept for a year",
  async (ending) => {
    const { status, headers } = await get(await builtFile(ending));

    expect(status).toBe(200);
    expect(headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(headers.get("referrer-policy")).toBe("same-origin");
    expect(headers.get("cache-control")).toBe(
      "public, max-age=31536000, immutable",
    );
  },
);

/** The addresses that a built style file names. */
async function addressesInStyles() {
  const { body } = await get(await builtFile("css"));
  return [...body.matchAll(/(?:url\(|@import )["']?([^"')]+)/g)].map(
    ([, address]) => address,
  );
}

test.each(["/", `/events/${EVENT_ID}`])(
  "No other site is contacted: the page %s names only files of the site",
  async (path) => {
    const { body } = await get(path);
    // Links to other sites are fine: nothing is asked until they are followed.
    const named = parse(body)
      .querySelectorAll("link, script, img, source, iframe, image, use")
      .flatMap((element) =>
        ["href", "src", "srcset"].map((name) => element.getAttribute(name)),
      )
      .filter((address) => address !== undefined);

    expect(named).not.toEqual([]);
    for (const address of [...named, ...(await addressesInStyles())]) {
      expect(new URL(address, siteUrl).origin, address).toBe(
        new URL(siteUrl).origin,
      );
    }
    expect(body).not.toMatch(/<style|style="[^"]*url\(/);
  },
);

test.each(["/", `/events/${EVENT_ID}`])(
  "the page %s isn't kept for later visits",
  async (path) => {
    const { status, headers } = await get(path);

    expect(status).toBe(200);
    expect(headers.get("cache-control")).toBeNull();
  },
);

/** `fetch` wouldn't let a test name another host. */
function askAs(host: string, path: string, method = "GET") {
  const { hostname, port } = new URL(siteUrl);
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    request(
      { hostname, port, path, method, headers: { Host: host } },
      (response) => {
        response.resume();
        resolve({
          status: response.statusCode,
          location: response.headers.location,
          robots: response.headers["x-robots-tag"],
          frames: response.headers["content-security-policy"],
          type: response.headers["x-content-type-options"],
        });
      },
    )
      .on("error", reject)
      .end();
  });
}

test.each(["GET", "POST"])(
  "Unencrypted request: a %s only leads to HTTPS",
  async (method) => {
    const calls = database.calls.length;
    expect(await askAs("site.localhost", "/submit-event?x=1", method)).toEqual({
      status: 308,
      location: "https://site.localhost/submit-event?x=1",
      robots: "noindex, nofollow",
      frames: "frame-ancestors 'none'",
      type: "nosniff",
    });
    expect(database.calls).toHaveLength(calls);
  },
);

test("browsers are told to use only HTTPS, by pages and files", async () => {
  for (const path of ["/", "/favicon.ico", "/no-such-page"]) {
    expect((await get(path)).headers.get("strict-transport-security")).toBe(
      "max-age=31536000",
    );
  }
});

test("no answer may be shown in a frame or taken for another type", async () => {
  const paths = [
    "/",
    "/favicon.ico",
    await builtFile("js"),
    await builtFile("css"),
  ];
  for (const path of paths) {
    const { headers } = await get(path);
    expect(headers.get("x-content-type-options"), path).toBe("nosniff");
    expect(headers.get("content-security-policy"), path).toBe(
      "frame-ancestors 'none'",
    );
  }
});

test("the built site has no inbox for emails", async () => {
  expect((await get("/__inbox")).status).toBe(404);
  const response = await fetch(new URL("/__inbox/emails", siteUrl), {
    method: "POST",
    headers: { Authorization: `Bearer ${LOCAL_API_KEY}` },
    body: "{}",
  });
  expect(response.status).toBe(404);
});
