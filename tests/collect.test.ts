import { createServer, type RequestListener } from "node:http";
import { afterEach, describe, expect, test } from "vitest";

import { createPageFetcher } from "../collector/fetch-page";
import { safePort } from "./safe-port";

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanUp of cleanups.splice(0)) await cleanUp();
});

/** A small site on this machine that remembers what it was asked for. */
async function startSite(answer: RequestListener) {
  const requests: { path: string; agent?: string; at: number }[] = [];
  const server = createServer((request, response) => {
    requests.push({
      path: request.url ?? "",
      agent: request.headers["user-agent"],
      at: performance.now(),
    });
    answer(request, response);
  });
  const port = await safePort();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  cleanups.push(
    () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  );
  return { url: `http://127.0.0.1:${port}`, requests };
}

const page =
  (body: string | Buffer, contentType = "text/html; charset=utf-8") =>
  (...[, response]: Parameters<RequestListener>) => {
    response.setHeader("Content-Type", contentType);
    response.end(body);
  };

const redirect =
  (location: string, status = 302) =>
  (...[, response]: Parameters<RequestListener>) => {
    response.writeHead(status, { Location: location }).end();
  };

const fetcherFor = (
  url: string,
  options: Partial<Parameters<typeof createPageFetcher>[0]> = {},
) => createPageFetcher({ origins: [url], pauseMs: 0, ...options });

describe("fetching a page", () => {
  test("gives its text and says who we are", async () => {
    const site = await startSite(page("Програма"));

    expect(await fetcherFor(site.url)(`${site.url}/a?b=1`)).toBe("Програма");

    expect(site.requests).toMatchObject([
      { path: "/a?b=1", agent: "KidsEventsSofia/1.0" },
    ]);
  });

  test("waits after the end of the previous answer", async () => {
    let answeredAt = 0;
    const site = await startSite((_, response) => {
      setTimeout(() => {
        answeredAt = performance.now();
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end("slow");
      }, 100);
    });
    const fetchPage = fetcherFor(site.url, { pauseMs: 300 });

    const started = performance.now();
    await fetchPage(`${site.url}/1`);
    // Nothing came before the first one.
    expect(performance.now() - started).toBeLessThan(300);
    const firstAnswer = answeredAt;
    await fetchPage(`${site.url}/2`);

    // A timer may be a little early.
    expect(site.requests[1].at - firstAnswer).toBeGreaterThan(290);
  });

  test("waits five seconds unless told otherwise", async () => {
    const site = await startSite(page("text"));
    const fetchPage = createPageFetcher({ origins: [site.url] });

    await fetchPage(`${site.url}/1`);
    await fetchPage(`${site.url}/2`);

    const [first, second] = site.requests;
    expect(second.at - first.at).toBeGreaterThan(4_990);
  }, 10_000);

  test("waits before it follows a redirect too", async () => {
    const site = await startSite((request, response) =>
      (request.url === "/old" ? redirect("/new") : page("moved"))(
        request,
        response,
      ),
    );

    const text = await fetcherFor(site.url, { pauseMs: 300 })(
      `${site.url}/old`,
    );

    expect(text).toBe("moved");
    const [first, second] = site.requests;
    expect(second.path).toBe("/new");
    expect(second.at - first.at).toBeGreaterThan(290);
  });

  test.each<[string, RequestListener]>([
    ["no answer", () => {}],
    [
      "a body that never ends",
      (_, response) => {
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.write("half");
      },
    ],
  ])("fails in time with %s", async (_, answer) => {
    const site = await startSite(answer);

    await expect(
      fetcherFor(site.url, { timeoutMs: 200 })(`${site.url}/slow`),
    ).rejects.toThrow(`${site.url}/slow: no whole answer within 0.2 seconds`);
  });

  test.each([403, 404, 429, 500, 503, 204, 304])(
    "fails with status %i and doesn't try again",
    async (status) => {
      const site = await startSite((_, response) => {
        response.writeHead(status, { "Retry-After": "0" }).end();
      });

      await expect(fetcherFor(site.url)(`${site.url}/a`)).rejects.toThrow(
        `${site.url}/a: answered ${status} instead of 200`,
      );
      expect(site.requests).toHaveLength(1);
    },
  );

  test("fails when nothing listens, and says why", async () => {
    const url = `http://127.0.0.1:${await safePort()}`;

    await expect(fetcherFor(url)(`${url}/a`)).rejects.toThrow(
      /\/a: .*ECONNREFUSED/,
    );
  });

  test("doesn't follow a redirect to another host", async () => {
    const other = await startSite(page("other"));
    const site = await startSite(redirect(`${other.url}/a`));

    await expect(fetcherFor(site.url)(`${site.url}/a`)).rejects.toThrow(
      `${other.url}/a isn't an address of the source`,
    );
    expect(other.requests).toEqual([]);
  });

  test("doesn't follow a redirect to another scheme", async () => {
    const site = await startSite((_, response) => {
      const other = site.url.replace("http:", "https:");
      response.writeHead(301, { Location: other }).end();
    });

    await expect(fetcherFor(site.url)(`${site.url}/a`)).rejects.toThrow(
      "isn't an address of the source",
    );
    expect(site.requests).toHaveLength(1);
  });

  test("doesn't ask another host in the first place", async () => {
    const other = await startSite(page("other"));

    await expect(
      fetcherFor("https://example.org")(`${other.url}/a`),
    ).rejects.toThrow("isn't an address of the source");
    expect(other.requests).toEqual([]);
  });

  test("gives up after three redirects", async () => {
    let step = 0;
    const site = await startSite((request, response) =>
      redirect(`/${++step}`)(request, response),
    );

    await expect(fetcherFor(site.url)(`${site.url}/0`)).rejects.toThrow(
      `${site.url}/0: more than 3 redirects`,
    );
    expect(site.requests.map(({ path }) => path)).toEqual([
      "/0",
      "/1",
      "/2",
      "/3",
    ]);
  });

  test("fails with a redirect that leads nowhere", async () => {
    const site = await startSite((_, response) => {
      response.writeHead(302).end();
    });

    await expect(fetcherFor(site.url)(`${site.url}/a`)).rejects.toThrow(
      "a redirect without an address",
    );
  });

  test("never asks for the same page twice", async () => {
    const site = await startSite((request, response) =>
      (request.url === "/b" ? redirect("/a") : page("text"))(
        request,
        response,
      ),
    );
    const fetchPage = fetcherFor(site.url);
    await fetchPage(`${site.url}/a`);

    await expect(fetchPage(`${site.url}/b`)).rejects.toThrow(
      `${site.url}/a was already requested`,
    );
    expect(site.requests.map(({ path }) => path)).toEqual(["/a", "/b"]);
  });

  test("fails with a page that is too large", async () => {
    const site = await startSite(page("x".repeat(1_001)));

    await expect(
      fetcherFor(site.url, { maxBytes: 1_000 })(`${site.url}/a`),
    ).rejects.toThrow(`${site.url}/a: larger than 1000 bytes`);
  });

  // "Да" in windows-1251.
  const YES = Buffer.from([0xc4, 0xe0]);

  test.each([
    ["the header", YES, "text/html; charset=windows-1251"],
    ["a header with quotes", YES, 'text/html; charset="Windows-1251"'],
    [
      "the page",
      Buffer.concat([Buffer.from('<meta charset="windows-1251" />'), YES]),
      "text/html",
    ],
    [
      "the page's older form",
      Buffer.concat([
        Buffer.from(
          '<meta http-equiv="Content-Type" content="text/html; charset=windows-1251">',
        ),
        YES,
      ]),
      "text/html",
    ],
    [
      "the header rather than the page",
      Buffer.from('<meta charset="windows-1251">Да'),
      "text/html; charset=utf-8",
    ],
  ])("is decoded as %s says", async (_, body, contentType) => {
    const site = await startSite(page(body, contentType));

    expect(await fetcherFor(site.url)(`${site.url}/a`)).toMatch(/Да$/);
  });

  test.each([
    ["no encoding", "text/html", "doesn't say its encoding"],
    [
      "an unknown encoding",
      "text/html; charset=made-up",
      'can\'t be read as "made-up"',
    ],
    [
      "bytes that its encoding doesn't have",
      "text/html; charset=utf-8",
      'can\'t be read as "utf-8"',
    ],
  ])("fails with %s", async (_, contentType, message) => {
    const site = await startSite(page(YES, contentType));

    await expect(fetcherFor(site.url)(`${site.url}/a`)).rejects.toThrow(
      message,
    );
  });
});
