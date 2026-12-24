import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";

import { checkSite, checkSiteUntilFine } from "../scripts/check-site";
import { safePort } from "./safe-port";

type Answer = {
  status?: number;
  headers?: Record<string, string>;
  body?: string;
};

const PROTECTED = {
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "same-origin",
};
const KEPT = {
  ...PROTECTED,
  "Cache-Control": "public, max-age=31536000, immutable",
};

const EVENT = "/events/5eed0000-0000-4000-8000-000000000001";
const UNKNOWN = "/no-such-page";
const SCRIPT = "/assets/entry.client-a1b2.js";
const STYLE = "/assets/root-c3d4.css";

const HOME_HTML = `<link rel="stylesheet" href="${STYLE}"/>
<a href="${EVENT}">Приказка</a>
<script type="module">import "${SCRIPT}";</script>`;

function workingSite(): Record<string, Answer> {
  return {
    "/health": { body: '{"site":"ok","database":"ok"}' },
    "/": { body: HOME_HTML },
    [EVENT]: {},
    [UNKNOWN]: { status: 404 },
    [SCRIPT]: { headers: KEPT },
    [STYLE]: { headers: KEPT },
    "/favicon.ico": {},
  };
}

let answers: Record<string, Answer>;
/** While set, nothing is answered. */
let silent: boolean;
/** How long each answer takes. */
let delayMs: number;
/** What was asked for. */
let requested: string[];
let siteUrl: string;

const server = createServer((request, response: ServerResponse) => {
  requested.push(request.url ?? "");
  if (silent) return;
  const {
    status = 200,
    headers = PROTECTED,
    body = "",
  } = answers[request.url ?? ""] ?? { status: 404 };
  const answer = () => response.writeHead(status, headers).end(body);
  if (delayMs > 0) setTimeout(answer, delayMs);
  else answer();
});

beforeAll(async () => {
  const freePort = await safePort();
  await new Promise<void>((resolve) =>
    server.listen(freePort, "127.0.0.1", resolve),
  );
  const { port } = server.address() as AddressInfo;
  siteUrl = `http://127.0.0.1:${port}`;
});

afterAll(() => {
  server.close();
  server.closeAllConnections();
});

beforeEach(() => {
  answers = workingSite();
  silent = false;
  delayMs = 0;
  requested = [];
});

function expectNoAddress(problems: string[], address: string) {
  const { hostname, port } = new URL(address);
  for (const problem of problems) {
    expect(problem).not.toContain(hostname);
    expect(problem).not.toContain(port);
  }
}

async function problemsOfSite(isListed = false) {
  const problems = await checkSite(siteUrl, { isListed });
  expectNoAddress(problems, siteUrl);
  return problems;
}

test("a working site has nothing wrong", async () => {
  expect(await problemsOfSite()).toEqual([]);
});

describe("without encryption", () => {
  const problems = () => checkSite(siteUrl, { plainUrl: siteUrl + "/plain" });
  const PROBLEM = "Without encryption: the site doesn't lead to HTTPS";

  test("a site that leads to HTTPS has nothing wrong", async () => {
    answers["/plain"] = {
      status: 308,
      headers: { Location: "https://example.test/" },
    };
    expect(await problems()).toEqual([]);
  });

  test("one that answers with a page, or leads elsewhere, is wrong", async () => {
    answers["/plain"] = {};
    expect(await problems()).toEqual([PROBLEM]);
    answers["/plain"] = {
      status: 308,
      headers: { Location: "http://example.test/" },
    };
    expect(await problems()).toEqual([PROBLEM]);
  });

  test("once the time is up, it isn't asked any more", async () => {
    const problems = await checkSite(siteUrl, {
      plainUrl: siteUrl + "/plain",
      until: Date.now() - 1,
    });
    expect(problems).toContain(
      "Without encryption: not checked, the time was up",
    );
    expect(requested).toEqual([]);
  });

  test("one that doesn't answer at all is fine", async () => {
    const problems = await checkSite(siteUrl, {
      plainUrl: `http://127.0.0.1:${await safePort()}/`,
    });
    expect(problems).toEqual([]);
  });
});

describe("a listed site", () => {
  const PUBLIC = { "Referrer-Policy": "strict-origin-when-cross-origin" };
  const PRIVATE = { ...PUBLIC, "X-Robots-Tag": "noindex, nofollow" };
  beforeEach(() => {
    answers = {
      ...answers,
      "/": { body: HOME_HTML, headers: PUBLIC },
      [EVENT]: { headers: PUBLIC },
      "/health": { ...answers["/health"], headers: PRIVATE },
      [UNKNOWN]: { status: 404, headers: PRIVATE },
      "/robots.txt": { headers: PRIVATE, body: "Sitemap: https://x/sitemap.xml" },
      "/sitemap.xml": { headers: PRIVATE, body: "<urlset></urlset>" },
    };
  });

  test("a working one has nothing wrong", async () => {
    expect(await problemsOfSite(true)).toEqual([]);
  });

  test("Listing doesn't work: pages that forbid it are reported", async () => {
    answers["/"].headers = PRIVATE;
    answers[EVENT].headers = PRIVATE;
    expect(await problemsOfSite(true)).toEqual([
      "The home page: search engines can't list it",
      "The event page: search engines can't list it",
    ]);
  });

  test("a missing or empty file for search engines is reported", async () => {
    answers["/robots.txt"].body = "";
    answers["/sitemap.xml"] = { status: 404, headers: PRIVATE };
    expect(await problemsOfSite(true)).toEqual([
      "The rules for search engines: don't name the list of events",
      "The list of events for search engines: answered 404, not 200",
    ]);
  });

  test("a private answer that may be listed is reported", async () => {
    answers[UNKNOWN].headers = PUBLIC;
    expect(await problemsOfSite(true)).toEqual([
      "An unknown address: search engines may list it",
    ]);
  });
});

test("a site that can't reach its database is reported", async () => {
  answers["/health"] = {
    status: 503,
    body: '{"site":"ok","database":"unavailable"}',
  };
  answers["/"] = { status: 503 };

  expect(await problemsOfSite()).toEqual([
    "The health check: the site can't reach its database",
    "The home page: answered 503, not 200",
  ]);
});

test.each([
  ["/health", "The health check"],
  ["/", "The home page"],
  [EVENT, "The event page"],
  [UNKNOWN, "An unknown address"],
  [SCRIPT, "A script file"],
  [STYLE, "A style file"],
  ["/favicon.ico", "The icon"],
])("an answer of %s that may be listed is reported", async (path, kind) => {
  const { headers = PROTECTED } = answers[path];
  answers[path] = {
    ...answers[path],
    headers: { ...headers, "X-Robots-Tag": "all" },
  };

  expect(await problemsOfSite()).toEqual([
    `${kind}: search engines may list it`,
  ]);
});

test("a health check that is fine except for its database is reported", async () => {
  answers["/health"] = { body: '{"site":"ok","database":"unavailable"}' };

  expect(await problemsOfSite()).toEqual([
    "The health check: the site can't reach its database",
  ]);
});

test.each([
  "noindex",
  "nofollow",
  "googlebot: noindex, nofollow",
  "noindex, nofollow, unavailable_after: 2099-01-01",
])("the rule %j for search engines isn't enough", async (rule) => {
  answers[EVENT] = { headers: { ...PROTECTED, "X-Robots-Tag": rule } };

  expect(await problemsOfSite()).toEqual([
    "The event page: search engines may list it",
  ]);
});

test("a missing referrer rule is reported", async () => {
  answers[EVENT] = {
    headers: { "X-Robots-Tag": PROTECTED["X-Robots-Tag"] },
  };

  expect(await problemsOfSite()).toEqual([
    "The event page: other sites may learn the address",
  ]);
});

test("a home page that says there are no events has nothing wrong", async () => {
  answers["/"] = {
    body: HOME_HTML.replace(
      /<a .*<\/a>/,
      "<p>В момента няма предстоящи събития.</p>",
    ),
  };

  expect(await problemsOfSite()).toEqual([]);
});

test("a home page with neither events nor that text is reported", async () => {
  answers["/"] = { body: HOME_HTML.replace(EVENT, "/") };

  expect(await problemsOfSite()).toEqual([
    "The home page: shows no events and doesn't say that there are none",
  ]);
});

test("a home page that names no script or style file is reported", async () => {
  answers["/"] = { body: `<a href="${EVENT}">Приказка</a>` };

  expect(await problemsOfSite()).toEqual([
    "A script file: the home page names none",
    "A style file: the home page names none",
  ]);
});

test.each([
  [SCRIPT, "A script file"],
  [STYLE, "A style file"],
])("%s that browsers can't keep is reported", async (path, kind) => {
  answers[path] = {
    headers: {
      ...PROTECTED,
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  };

  expect(await problemsOfSite()).toEqual([
    `${kind}: browsers can't keep it for a year`,
  ]);
});

test.each(["no-store", "no-cache", "No-Cache"])(
  "a script file with a year and %s is reported",
  async (rule) => {
    answers[SCRIPT] = {
      headers: {
        ...PROTECTED,
        "Cache-Control": `public, max-age=31536000, ${rule}`,
      },
    };

    expect(await problemsOfSite()).toEqual([
      "A script file: browsers can't keep it for a year",
    ]);
  },
);

test("a page that browsers may keep is reported", async () => {
  answers["/"] = { headers: KEPT, body: HOME_HTML };

  expect(await problemsOfSite()).toEqual([
    "The home page: browsers may keep it for later visits",
  ]);
});

test("an unknown address that is found is reported", async () => {
  answers[UNKNOWN] = {};

  expect(await problemsOfSite()).toEqual([
    "An unknown address: answered 200, not 404",
  ]);
});

test("a redirect is not followed", async () => {
  answers[EVENT] = {
    status: 302,
    headers: { ...PROTECTED, Location: "/" },
  };

  expect(await problemsOfSite()).toEqual([
    "The event page: answered 302, not 200",
  ]);
});

test("a site that never answers is reported", async () => {
  silent = true;

  const problems = await checkSite(siteUrl, { requestTimeoutMs: 50 });

  expect(problems).toContain("The home page: no answer");
  expectNoAddress(problems, siteUrl);
});

test("a site that can't be found is reported without its address", async () => {
  const address = "https://secret-name-0123456789abcdef.invalid:4443";

  const problems = await checkSite(address);

  expect(problems).toContain("The home page: no answer");
  expectNoAddress(problems, address);
});

test("an address that isn't one is reported without repeating it", async () => {
  expect(await checkSite("secret-name")).toEqual([
    "The address isn't a valid web address",
  ]);
});

test("a site that works only at the second try has nothing wrong", async () => {
  answers["/health"] = { status: 503 };
  setTimeout(() => {
    answers = workingSite();
  }, 100);

  expect(
    await checkSiteUntilFine(siteUrl, { forMs: 5_000, pauseMs: 200 }),
  ).toEqual([]);
});

test("a site that stays broken is reported after the time has passed", async () => {
  answers[UNKNOWN] = {};
  const started = Date.now();

  const problems = await checkSiteUntilFine(siteUrl, {
    forMs: 200,
    pauseMs: 50,
  });

  expect(Date.now() - started).toBeGreaterThanOrEqual(200);
  expect(problems).toEqual(["An unknown address: answered 200, not 404"]);
});

test("a site that never answers is given up soon after the time", async () => {
  silent = true;
  const started = Date.now();

  const problems = await checkSiteUntilFine(siteUrl, {
    forMs: 200,
    pauseMs: 50,
    requestTimeoutMs: 400,
  });

  // The time and one request, not one for each kind of answer.
  expect(Date.now() - started).toBeLessThan(900);
  expect(problems).toContain("The health check: no answer");
  expect(problems).toContain("The icon: not checked, the time was up");
  expectNoAddress(problems, siteUrl);
});

test("no new check starts after the time", async () => {
  answers[UNKNOWN] = {};
  const started = Date.now();

  const problems = await checkSiteUntilFine(siteUrl, {
    forMs: 200,
    pauseMs: 2_000,
  });

  expect(Date.now() - started).toBeLessThan(1_000);
  expect(requested.filter((path) => path === "/health")).toHaveLength(1);
  expect(problems).toEqual(["An unknown address: answered 200, not 404"]);
});

test("a check that has started in time may finish after it", async () => {
  delayMs = 60;

  expect(
    await checkSiteUntilFine(siteUrl, { forMs: 100, requestTimeoutMs: 5_000 }),
  ).toEqual([]);
});

test("the first check can wait until the new version is in use", async () => {
  // The old version is fine, and the new one isn't.
  setTimeout(() => {
    answers["/health"] = { status: 503 };
  }, 100);

  const problems = await checkSiteUntilFine(siteUrl, {
    waitMs: 300,
    forMs: 100,
    pauseMs: 50,
  });

  expect(problems).toEqual([
    "The health check: the site can't reach its database",
  ]);
});
