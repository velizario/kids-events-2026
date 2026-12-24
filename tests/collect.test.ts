import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type RequestListener } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, test } from "vitest";

import {
  collect,
  type Collection,
  type Store,
  storeIn,
  switchIn,
} from "../collector/collect";
import type { Source } from "../collector/source";
import { SOURCES } from "../collector/sources";
import { createPageFetcher } from "../collector/fetch-page";
import { safePort } from "./safe-port";
import { savedPage, savedPageAt } from "./saved-pages";
import { startStandInDatabase } from "./stand-in-database";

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

  test("takes an address with another fragment for the same page", async () => {
    const site = await startSite(page("text"));
    const fetchPage = fetcherFor(site.url);
    await fetchPage(`${site.url}/a#one`);

    await expect(fetchPage(`${site.url}/a#two`)).rejects.toThrow(
      `${site.url}/a was already requested`,
    );
    expect(site.requests).toHaveLength(1);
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

// Made up.
const SETTINGS = {
  SUPABASE_PROJECT_REF: "madeupprojectref1234",
  SUPABASE_COLLECTOR_KEY: "sb_secret_made-up_key",
};

const SITE = "https://sofiapuppet.com";
const programme = (month: string) =>
  `${SITE}/programa.php?year=${month.slice(0, 4)}&month=${month.slice(5)}`;
const showPage = (path: string) => `${SITE}/${encodeURIComponent(path)}`;
const FOX = showPage("лисичката-и-луната___101");
const CLOUD = showPage("облачето-бум___102");
const JOURNEY = showPage("голямото-пътешествие___103");
const CRICKET = showPage("песента-на-щурчето___104");
const WORKSHOP = showPage("зимна-творческа-работилница___106");
const LIGHTHOUSE = showPage("тайната-на-стария-фар___107");

const NUMBERS = {
  events_added: 1,
  events_changed: 2,
  performances_added: 3,
  performances_removed: 4,
  performances_kept: 5,
};

/**
 * Runs a collection on the saved pages, with everything around it replaced.
 * The usual time is before every performance on them.
 */
async function run({
  env = {},
  now = "2026-12-01T03:17:00Z",
  pageAt = savedPageAt,
  store = async () => NUMBERS,
  isEnabled = async () => true,
  sources,
  root,
}: {
  env?: Record<string, string | undefined>;
  now?: string;
  pageAt?: (url: string) => string;
  store?: Store;
  isEnabled?: (source: string) => Promise<boolean>;
  sources?: Source[];
  root?: string;
} = {}) {
  const requested: string[] = [];
  const collections: Collection[] = [];
  const lines: string[] = [];
  const exitCode = await collect({
    env: { ...SETTINGS, ...env },
    openSource: () => async (url) => {
      requested.push(url);
      return pageAt(url);
    },
    openSwitch: () => isEnabled,
    openStore: () => (collection) => {
      collections.push(collection);
      return store(collection);
    },
    sources,
    now: () => new Date(now),
    print: (line) => lines.push(line),
    root,
  });
  return {
    exitCode,
    requested,
    collections,
    output: lines.join("\n"),
    log: lines.map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}

/** A programme page without performances, for a month that isn't saved. */
const emptyMonth = (name: string) =>
  savedPage("programme-2027-02").replaceAll(
    "Програма Февруари 2027",
    `Програма ${name}`,
  );

/** February's page with performances of one show in the first hall. */
const februaryWith = (dates: string[]) => {
  const list = '<div class="play-prog-list">';
  const entries = dates.map(
    (date) => `<div class="play-prog-item"><div>${date}</div>
      <a href="облачето-бум___102">ОБЛАЧЕТО БУМ
        <span class="recommended-for"> - детска</span></a></div>`,
  );
  return savedPage("programme-2027-02").replace(list, list + entries.join(""));
};

describe("a collection", () => {
  test("stores the performances of all three months at once", async () => {
    const { exitCode, requested, collections } = await run();

    expect(exitCode).toBe(0);
    expect(requested.slice(0, 3)).toEqual(
      ["2026-12", "2027-01", "2027-02"].map(programme),
    );
    expect(collections).toHaveLength(1);
    const [{ events, ...rest }] = collections;
    expect(rest).toEqual({
      source: "sofia-puppet-theatre",
      fromDay: "2026-12-01",
      untilDay: "2027-03-01",
      acceptFewer: false,
    });
    expect(events.map(({ key, performances }) => [key, performances])).toEqual([
      [
        "101/gurko",
        ["2026-12-05T11:00", "2026-12-12T11:00", "2027-01-10T11:00"],
      ],
      ["101/sakazov", ["2026-12-12T11:00", "2027-01-30T11:00"]],
      ["104/gurko", ["2026-12-27T11:00"]],
      [
        "102/sakazov",
        ["2026-12-13T10:30", "2026-12-13T11:30", "2027-01-13T09:30"],
      ],
      ["106/sakazov", ["2026-12-20T12:00"]],
      ["103/gurko", ["2027-01-16T17:00"]],
    ]);
    expect(events[0]).toMatchObject({
      title: "Лисичката и луната",
      age_min: 4,
      venue: "Салон „Ген. Гурко“",
      organiser_url: FOX,
    });
  });

  test("has a new performance on its day and at its time", async () => {
    const { collections } = await run({
      pageAt: (url) =>
        url === programme("2027-02")
          ? februaryWith(["7 Февруари, неделя, от 12:00 часа"])
          : savedPageAt(url),
    });

    expect(
      collections[0].events.find(({ key }) => key === "102/gurko"),
    ).toMatchObject({
      title: "ОБЛАЧЕТО БУМ",
      performances: ["2027-02-07T12:00"],
    });
  });

  test("asks for the page of a show with ten performances once", async () => {
    const dates = Array.from(
      { length: 10 },
      (_, n) => `7 Февруари, неделя, от ${9 + n}:00 часа`,
    );

    const { requested, collections } = await run({
      pageAt: (url) =>
        url === programme("2027-02") ? februaryWith(dates) : savedPageAt(url),
    });

    expect(
      collections[0].events.find(({ key }) => key === "102/gurko")
        ?.performances,
    ).toHaveLength(10);
    // The show for adults isn't among them.
    expect(requested.slice(3)).toEqual([
      FOX,
      CRICKET,
      CLOUD,
      WORKSHOP,
      JOURNEY,
      LIGHTHOUSE,
    ]);
  });

  test("leaves out what has started, and doesn't read its show", async () => {
    // 11:00 in Sofia, when the cricket's only performance starts.
    const { requested, collections } = await run({
      now: "2026-12-27T09:00:00Z",
    });

    expect(requested).not.toContain(CRICKET);
    expect(requested).not.toContain(WORKSHOP);
    expect(
      collections[0].events.flatMap(({ performances }) => performances),
    ).toEqual([
      "2027-01-10T11:00",
      "2027-01-30T11:00",
      "2027-01-16T17:00",
      "2027-01-13T09:30",
    ]);
  });

  test("still has what starts within a minute", async () => {
    const { requested } = await run({ now: "2026-12-27T08:59:59Z" });

    expect(requested).toContain(CRICKET);
  });

  test.each([
    {
      now: "2026-12-31T21:59:00Z",
      months: ["2026-12", "2027-01", "2027-02"],
      period: ["2026-12-01", "2027-03-01"],
    },
    {
      // Already January in Sofia.
      now: "2026-12-31T22:00:00Z",
      months: ["2027-01", "2027-02", "2027-03"],
      period: ["2027-01-01", "2027-04-01"],
    },
    {
      now: "2026-11-15T03:17:00Z",
      months: ["2026-11", "2026-12", "2027-01"],
      period: ["2026-11-01", "2027-02-01"],
    },
    {
      now: "2026-10-15T03:17:00Z",
      months: ["2026-10", "2026-11", "2026-12"],
      period: ["2026-10-01", "2027-01-01"],
    },
  ])("at $now reads $months", async ({ now, months, period }) => {
    const notSaved = new Map([
      [programme("2026-10"), emptyMonth("Октомври 2026")],
      [programme("2026-11"), emptyMonth("Ноември 2026")],
      [programme("2027-03"), emptyMonth("Март 2027")],
    ]);

    const { exitCode, requested, collections } = await run({
      now,
      pageAt: (url) => notSaved.get(url) ?? savedPageAt(url),
    });

    expect(exitCode).toBe(0);
    expect(requested.slice(0, 3)).toEqual(months.map(programme));
    const [{ fromDay, untilDay }] = collections;
    expect([fromDay, untilDay]).toEqual(period);
  });

  test.each([
    [{ COLLECT_SOURCE: "", COLLECT_ACCEPT_FEWER: "" }, false],
    [
      { COLLECT_SOURCE: "sofia-puppet-theatre", COLLECT_ACCEPT_FEWER: "false" },
      false,
    ],
    [{ COLLECT_ACCEPT_FEWER: "true" }, true],
  ])("accepts the settings %o", async (env, acceptFewer) => {
    const { exitCode, collections } = await run({ env });

    expect(exitCode).toBe(0);
    expect(collections).toMatchObject([
      { source: "sofia-puppet-theatre", acceptFewer },
    ]);
  });
});

describe("the switch and the permission of a source", () => {
  const notAllowed = [{ ...SOURCES[0], permittedOn: null }];

  test("Daily run of a source that is off: reads nothing, and is no failure", async () => {
    const asked: string[] = [];
    const { exitCode, requested, collections, log } = await run({
      isEnabled: async (source) => {
        asked.push(source);
        return false;
      },
      // Nobody needs to hear of this while the source is off.
      sources: notAllowed,
    });

    expect(exitCode).toBe(0);
    expect(asked).toEqual(["sofia-puppet-theatre"]);
    expect(requested).toEqual([]);
    expect(collections).toEqual([]);
    expect(log).toEqual([
      {
        run: expect.any(String),
        message: "The source is switched off. Nothing was read.",
        source: "sofia-puppet-theatre",
      },
    ]);
  });

  test("Permission still open: fails before any request", async () => {
    const { exitCode, requested, collections, log } = await run({
      sources: notAllowed,
    });

    expect(exitCode).toBe(1);
    expect(requested).toEqual([]);
    expect(collections).toEqual([]);
    expect(log.at(-1)).toMatchObject({
      message: "Failed: checking the source's permission. Nothing has changed.",
      error: expect.stringContaining("docs/sources/sofia-puppet-theatre.md"),
    });
  });

  test("fails before any request when the database can't be asked", async () => {
    const { exitCode, requested, log } = await run({
      isEnabled: () => Promise.reject(new Error("made-up failure")),
    });

    expect(exitCode).toBe(1);
    expect(requested).toEqual([]);
    expect(log.at(-1)).toMatchObject({
      message:
        "Failed: asking whether the source is switched on. Nothing has changed.",
      error: "made-up failure",
    });
  });

  test("a permission is a day, and its record says so too", () => {
    for (const { permittedOn, record } of SOURCES) {
      const text = readFileSync(record, "utf8");
      if (permittedOn === null) expect(text).toContain("**Not given yet.**");
      else expect(text).toMatch(new RegExp(`agreed in writing on ${permittedOn}`));
    }
  });
});

describe("the log of a collection", () => {
  test("has one object a line, all with the ID of the run", async () => {
    const [first, second] = [await run(), await run()];

    const ids = new Set(first.log.map((entry) => entry.run));
    expect([...ids]).toEqual([expect.stringMatching(/^[0-9a-f-]{36}$/)]);
    expect(ids).not.toContain(second.log[0].run);
    for (const { message } of first.log) {
      expect(message).toEqual(expect.any(String));
    }
  });

  test("names the pages read and the numbers stored", async () => {
    const { log, requested } = await run();

    expect(
      log
        .filter(({ message }) => message === "Page read")
        .map(({ url }) => url),
    ).toEqual(requested);
    expect(log.at(-1)).toMatchObject({ message: "Stored", stored: NUMBERS });
  });

  test("names each skipped title once, with its reason and number", async () => {
    const { log } = await run();

    expect(log.filter(({ message }) => message === "Skipped")).toEqual(
      [
        ["Нощен влак", "for adults", 2],
        ["ОБЛАЧЕТО БУМ", "on another stage", 1],
        ["Песента на щурчето", "on another stage", 1],
        ["Тайната на стария фар", "from age 13", 1],
      ].map(([title, reason, performances]) => ({
        run: expect.any(String),
        message: "Skipped",
        title,
        reason,
        performances,
      })),
    );
  });

  test("names what the programme skipped also when a show's page fails", async () => {
    const { exitCode, log } = await run({
      pageAt: (url) => {
        if (url === FOX) throw new Error("made-up failure");
        return savedPageAt(url);
      },
    });

    expect(exitCode).toBe(1);
    expect(log.filter(({ message }) => message === "Skipped")).toMatchObject([
      { title: "Нощен влак", reason: "for adults", performances: 2 },
      { title: "ОБЛАЧЕТО БУМ", reason: "on another stage", performances: 1 },
      {
        title: "Песента на щурчето",
        reason: "on another stage",
        performances: 1,
      },
    ]);
    expect(log.at(-1)).toMatchObject({ error: "made-up failure" });
  });

  test("says why a show has no description", async () => {
    const { log } = await run();

    expect(
      log.filter(({ message }) => message === "Show without a description"),
    ).toMatchObject([{ title: "Песента на щурчето", reason: "credits" }]);
  });

  test("never has the key or the project's reference", async () => {
    const { exitCode, output } = await run({
      store: async () => {
        throw new Error(
          `https://${SETTINGS.SUPABASE_PROJECT_REF}.supabase.co refused ` +
            `"Bearer ${SETTINGS.SUPABASE_COLLECTOR_KEY}"`,
        );
      },
    });

    expect(exitCode).toBe(1);
    expect(output).toContain("https://***.supabase.co refused");
    for (const secret of Object.values(SETTINGS)) {
      expect(output).not.toContain(secret);
    }
  });
});

describe("a collection fails", () => {
  test("at the first page that can't be read, and asks for no other", async () => {
    const { exitCode, requested, collections, log } = await run({
      pageAt: (url) => {
        if (url === FOX) throw new Error(`${url}: answered 403 instead of 200`);
        return savedPageAt(url);
      },
    });

    expect(exitCode).toBe(1);
    expect(requested.at(-1)).toBe(FOX);
    expect(collections).toEqual([]);
    expect(log.at(-1)).toMatchObject({
      message: "Failed: reading the source. Nothing has changed.",
      error: `${FOX}: answered 403 instead of 200`,
    });
  });

  test("at a page that looks different, and says which one", async () => {
    const { exitCode, requested, collections, log } = await run({
      pageAt: (url) => savedPageAt(url).replace("play-title-detail", "renamed"),
    });

    expect(exitCode).toBe(1);
    expect(requested.at(-1)).toBe(FOX);
    expect(collections).toEqual([]);
    expect(log.at(-1)).toMatchObject({
      error: `${FOX}: show page: 0 titles instead of 1`,
    });
  });

  test.each([
    ["recommended-age", "an age"],
    ["play-subject", "a text about the show"],
  ])("when every show has lost its %s", async (part, name) => {
    const { exitCode, requested, collections, log } = await run({
      pageAt: (url) => savedPageAt(url).replaceAll(part, "renamed"),
    });

    expect(requested.slice(3)).toHaveLength(6);
    expect(exitCode).toBe(1);
    expect(collections).toEqual([]);
    expect(log.at(-1)).toMatchObject({
      error: `None of the 6 shows has ${name}. The source has probably renamed that part of its pages.`,
    });
  });

  test.each([
    ["recommended-age", "an age"],
    ["play-subject", "a text about the show"],
  ])("not when only four shows lack their %s, but logs it", async (part, name) => {
    const { exitCode, requested, log } = await run({
      now: "2027-01-11T03:17:00Z",
      pageAt: (url) =>
        url === programme("2027-03")
          ? emptyMonth("Март 2027")
          : savedPageAt(url).replaceAll(part, "renamed"),
    });

    expect(requested.slice(3)).toHaveLength(4);
    expect(exitCode).toBe(0);
    expect(log).toContainEqual({
      run: expect.any(String),
      message: `None of the 4 shows has ${name}`,
    });
  });

  test("before any request when the source has no record", async () => {
    const root = mkdtempSync(join(tmpdir(), "collect-test-"));
    cleanups.push(async () => rmSync(root, { recursive: true }));

    const { exitCode, requested, collections, log } = await run({ root });

    expect(exitCode).toBe(1);
    expect(requested).toEqual([]);
    expect(collections).toEqual([]);
    expect(log.at(-1)).toMatchObject({
      message: "Failed: checking the source's record. Nothing has changed.",
      error: expect.stringContaining("docs/sources/sofia-puppet-theatre.md"),
    });
  });

  test.each([
    ["SUPABASE_PROJECT_REF", undefined, "isn't set"],
    ["SUPABASE_PROJECT_REF", " ", "isn't set"],
    [
      "SUPABASE_PROJECT_REF",
      "https://wrong-value.supabase.co",
      "must be 20 small letters or digits, not an address",
    ],
    ["SUPABASE_COLLECTOR_KEY", "", "isn't set"],
    [
      "SUPABASE_COLLECTOR_KEY",
      "sb_publishable_wrong-value",
      "must start with sb_secret_",
    ],
    [
      "SUPABASE_COLLECTOR_KEY",
      "sb_secret_wrong-value\n",
      "must start with sb_secret_",
    ],
    ["COLLECT_SOURCE", "wrong-value", "must be one of: sofia-puppet-theatre"],
    ["COLLECT_ACCEPT_FEWER", "wrong-value", "must be true or false"],
    ["COLLECT_ACCEPT_FEWER", "TRUE", "must be true or false"],
  ])("before any request when %s is %j", async (name, value, problem) => {
    const { exitCode, requested, collections, log, output } = await run({
      env: { [name]: value },
    });

    expect(exitCode).toBe(1);
    expect(requested).toEqual([]);
    expect(collections).toEqual([]);
    expect(log).toEqual([
      {
        run: expect.any(String),
        message: "Failed: checking the settings. Nothing has changed.",
        problems: [expect.stringContaining(`${name} ${problem}`)],
      },
    ]);
    expect(output).not.toContain("wrong-value");
  });
});

describe("storing in the database", () => {
  async function startDatabase(timeoutMs?: number) {
    const database = await startStandInDatabase();
    cleanups.push(() => database.stop());
    const client = createClient(database.url, SETTINGS.SUPABASE_COLLECTOR_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return {
      database,
      store: storeIn(client, timeoutMs),
      isEnabled: switchIn(client, timeoutMs),
    };
  }

  const answer =
    (status: number, body: unknown): RequestListener =>
    (_, response) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    };

  test("takes one call with everything", async () => {
    const { database, store } = await startDatabase();
    database.answerWith(answer(200, NUMBERS));

    const { exitCode, collections, log } = await run({
      store,
      env: { COLLECT_ACCEPT_FEWER: "true" },
    });

    expect(exitCode).toBe(0);
    expect(database.calls).toEqual([
      {
        path: "/rest/v1/rpc/store_collection",
        body: {
          collected_source: "sofia-puppet-theatre",
          from_day: "2026-12-01",
          until_day: "2027-03-01",
          collected_events: collections[0].events,
          accept_fewer: true,
        },
      },
    ]);
    expect(log.at(-1)).toMatchObject({ message: "Stored", stored: NUMBERS });
  });

  test("fails when the database can't be reached", async () => {
    const { database, store } = await startDatabase();

    const { exitCode, log } = await database.whileUnreachable(() =>
      run({ store }),
    );

    expect(exitCode).toBe(1);
    expect(log.at(-1)).toMatchObject({
      message: "Failed: storing the collection.",
      error: expect.stringMatching(/fetch failed.*ECONNREFUSED/),
    });
  });

  test("fails when the database doesn't answer in time", async () => {
    const { database, store } = await startDatabase(200);
    database.answerWith(() => {});

    const { exitCode, log } = await run({ store });

    expect(exitCode).toBe(1);
    expect(log.at(-1)).toMatchObject({
      error: expect.stringContaining("timeout"),
    });
    // It isn't tried again.
    expect(database.calls).toHaveLength(1);
  });

  test("fails with the database's reason when it refuses an event", async () => {
    const { database, store } = await startDatabase();
    database.answerWith(
      answer(400, {
        code: "22023",
        message: 'Event "101/gurko" has no venue',
        details: null,
        hint: null,
      }),
    );

    const { exitCode, log } = await run({ store });

    expect(exitCode).toBe(1);
    expect(log.at(-1)).toMatchObject({
      error: 'Event "101/gurko" has no venue (22023)',
    });
  });

  test("logs the status and the start of an answer that isn't the database's", async () => {
    const { database, store } = await startDatabase();
    const html = `<html>\n<h1>Bad gateway</h1>${"<p>x</p>".repeat(1_000)}`;
    database.answerWith((_, response) => {
      response.writeHead(502, { "Content-Type": "text/html" }).end(html);
    });

    const { exitCode, log } = await run({ store });

    expect(exitCode).toBe(1);
    const error = String(log.at(-1)!.error);
    expect(error).toMatch(/^HTTP 502: <html> <h1>Bad gateway<\/h1>/);
    expect(error).toHaveLength(500);
  });

  test.each([
    [502, '{"error":"made-up"}', /^HTTP 502: .*made-up/],
    [404, "", /^HTTP \d+: no numbers/],
    [200, "", /^HTTP 200: no numbers/],
  ])("fails with an answer of %i and %j", async (status, body, expected) => {
    const { database, store } = await startDatabase();
    database.answerWith((_, response) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(body);
    });

    const { exitCode, log } = await run({ store });

    expect(exitCode).toBe(1);
    expect(log.at(-1)).toMatchObject({
      message: "Failed: storing the collection.",
      error: expect.stringMatching(expected),
    });
  });

  test("hides a secret also where a long answer is cut", async () => {
    const { database, store } = await startDatabase();
    const { SUPABASE_PROJECT_REF: ref } = SETTINGS;
    // Every place where a cut could fall is inside the reference.
    database.answerWith((_, response) => {
      response.writeHead(502).end(ref.repeat(100));
    });

    const { output } = await run({ store });

    expect(output).toContain("HTTP 502: ***");
    expect(output).not.toContain(ref.slice(0, 5));
  });

  test.each([
    [200, true, true],
    [200, false, false],
  ])("asks whether the source is on: %i %j", async (status, body, expected) => {
    const { database, isEnabled } = await startDatabase();
    database.answerWith(answer(status, body));

    expect(await isEnabled("sofia-puppet-theatre")).toBe(expected);
    expect(database.calls).toEqual([
      {
        path: "/rest/v1/rpc/source_is_enabled",
        body: { source: "sofia-puppet-theatre" },
      },
    ]);
  });

  test.each([
    [200, null, /^HTTP 200: not an answer/],
    [200, "yes", /^HTTP 200: not an answer/],
    [403, { code: "42501", message: "permission denied" }, /^permission denied/],
  ])("a switch that answers %i %j is a failure", async (status, body, expected) => {
    const { database, isEnabled } = await startDatabase();
    database.answerWith(answer(status, body));

    await expect(isEnabled("sofia-puppet-theatre")).rejects.toThrow(expected);
  });

  test("says that nothing changed when the source was switched off meanwhile", async () => {
    const { database, store } = await startDatabase();
    const message = 'The source "sofia-puppet-theatre" is switched off';
    database.answerWith(
      answer(400, { code: "KE002", message, details: null, hint: null }),
    );

    const { exitCode, log } = await run({ store });

    expect(exitCode).toBe(1);
    expect(log.at(-1)).toMatchObject({ error: `${message} (KE002)` });
  });

  test("says what to do when more than half would disappear", async () => {
    const { database, store } = await startDatabase();
    const message = "The collection would remove 15 of 20 upcoming performances";
    database.answerWith(
      answer(400, { code: "KE001", message, details: null, hint: null }),
    );

    const { exitCode, log } = await run({ store });

    expect(exitCode).toBe(1);
    const { error } = log.at(-1)!;
    expect(error).toContain(message);
    expect(error).toContain("Nothing has changed.");
    expect(error).toContain("Actions > Collect events > Run workflow");
    // The end, so nothing is cut off.
    expect(error).toMatch(/tick "accept fewer performances"\.$/);
  });
});

// Without settings it stops before any request.
test("the script itself starts, and fails without settings", () => {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !/^(SUPABASE|COLLECT)_/i.test(name),
    ),
  );

  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ["collector/collect.ts"],
    { env, encoding: "utf8" },
  );

  expect(status).toBe(1);
  expect(stderr).toBe("");
  expect(stdout).toContain("SUPABASE_PROJECT_REF isn't set");
  expect(stdout).toContain("SUPABASE_COLLECTOR_KEY isn't set");
});
