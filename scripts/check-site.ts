// What is wrong with a published site. The address is a secret, so no message
// contains it, and no error's own text, because network errors name the host.
import { texts } from "../app/texts/bg.ts";

type Answer = { status: number; headers: Headers; body: string };

/** What the browser may do with an answer later. */
type Keeping = "for a year" | "not at all" | "any";

/** Who may find an answer once the site is listed. */
type Finding = "public" | "private";

const A_YEAR = /(?:^|[\s,])max-age=31536000(?![0-9])/i;
const NOT_KEPT = /no-store|no-cache/i;
const KEPT_AT_ALL = /(?:^|[\s,])(?:(?:s-)?max-?age="?0*[1-9]|immutable)/i;

const DATABASE_UNREACHABLE =
  "The health check: the site can't reach its database";

function plainAddress(url: string): string | null {
  return url.startsWith("https://") ? url.replace("https", "http") : null;
}

/**
 * One pass over the site. An empty list means that all is fine. No request goes
 * on after `until`, a time as in Date.now().
 */
export async function checkSite(
  url: string,
  {
    isListed = false,
    requestTimeoutMs = 10_000,
    until = Infinity,
    /** The same site without encryption; null if there is none to check. */
    plainUrl = plainAddress(url),
  }: {
    isListed?: boolean;
    requestTimeoutMs?: number;
    until?: number;
    plainUrl?: string | null;
  } = {},
): Promise<string[]> {
  if (!URL.canParse(url)) return ["The address isn't a valid web address"];

  const problems: string[] = [];

  /** Asks for one thing and reports what every answer must have. */
  async function ask(
    kind: string,
    path: string,
    keeping: Keeping,
    { expected = 200, finding = "private" as Finding } = {},
  ): Promise<Answer | null> {
    const timeLeft = until - Date.now();
    if (timeLeft <= 0) {
      problems.push(`${kind}: not checked, the time was up`);
      return null;
    }
    let answer: Answer;
    try {
      const response = await fetch(new URL(path, url), {
        redirect: "manual",
        signal: AbortSignal.timeout(Math.min(requestTimeoutMs, timeLeft)),
      });
      answer = {
        status: response.status,
        headers: response.headers,
        body: await response.text(),
      };
    } catch {
      problems.push(`${kind}: no answer`);
      return null;
    }

    const { status, headers } = answer;
    const robots = headers.get("x-robots-tag");
    if (isListed && finding === "public") {
      // An error has its own message below.
      if (robots !== null && status === expected) {
        problems.push(`${kind}: search engines can't list it`);
      }
    } else if (robots !== "noindex, nofollow") {
      problems.push(`${kind}: search engines may list it`);
    }
    const referrer = headers.get("referrer-policy");
    if (
      referrer !== "same-origin" &&
      !(isListed && referrer === "strict-origin-when-cross-origin")
    ) {
      problems.push(`${kind}: other sites may learn the address`);
    }
    // What else a wrong answer has or lacks says nothing about the right one.
    if (status !== expected) {
      // The health check answers 503 when it can't reach the database.
      problems.push(
        path === "/health" && status === 503
          ? DATABASE_UNREACHABLE
          : `${kind}: answered ${status}, not ${expected}`,
      );
      return null;
    }
    const cacheControl = headers.get("cache-control") ?? "";
    if (
      keeping === "for a year" &&
      (!A_YEAR.test(cacheControl) || NOT_KEPT.test(cacheControl))
    ) {
      problems.push(`${kind}: browsers can't keep it for a year`);
    }
    if (keeping === "not at all" && KEPT_AT_ALL.test(cacheControl)) {
      problems.push(`${kind}: browsers may keep it for later visits`);
    }
    return answer;
  }

  const health = await ask("The health check", "/health", "any");
  if (health && !/"database":\s*"ok"/.test(health.body)) {
    problems.push(DATABASE_UNREACHABLE);
  }

  const home = await ask("The home page", "/", "not at all", {
    finding: "public",
  });
  if (home) {
    const event = /href="(\/events\/[^"/]+)"/.exec(home.body)?.[1];
    if (event) {
      await ask("The event page", event, "not at all", { finding: "public" });
    } else if (!home.body.includes(texts.noUpcomingEvents)) {
      problems.push(
        "The home page: shows no events and doesn't say that there are none",
      );
    }
    await askNamedFile("A script file", home.body, "js");
    await askNamedFile("A style file", home.body, "css");
  }

  await ask("An unknown address", "/no-such-page", "not at all", {
    expected: 404,
  });
  await ask("The icon", "/favicon.ico", "any");
  if (plainUrl !== null) await checkWithoutEncryption(plainUrl);
  if (isListed) {
    const rules = await ask("The rules for search engines", "/robots.txt", "any");
    if (rules && !/^Sitemap: https:\/\/\S+$/m.test(rules.body)) {
      problems.push(
        "The rules for search engines: don't name the list of events",
      );
    }
    await ask("The list of events for search engines", "/sitemap.xml", "any");
  }
  return problems;

  async function checkWithoutEncryption(address: string) {
    const timeLeft = until - Date.now();
    if (timeLeft <= 0) {
      problems.push("Without encryption: not checked, the time was up");
      return;
    }
    let location: string | null;
    try {
      const response = await fetch(address, {
        redirect: "manual",
        signal: AbortSignal.timeout(Math.min(requestTimeoutMs, timeLeft)),
      });
      await response.body?.cancel();
      location = response.headers.get("location");
    } catch {
      // What nobody answers can't be read by others either.
      return;
    }
    if (!location?.startsWith("https://")) {
      problems.push("Without encryption: the site doesn't lead to HTTPS");
    }
  }

  async function askNamedFile(kind: string, html: string, ending: string) {
    const path = new RegExp(`"(/assets/[^"]+\\.${ending})"`).exec(html)?.[1];
    if (path) {
      await ask(kind, path, "for a year");
    } else {
      problems.push(`${kind}: the home page names none`);
    }
  }
}

/**
 * Repeats the check, because a new address can take a moment to work, until
 * nothing is wrong or the time has passed. Returns what the last pass found.
 * A pass that has begun by then gets the time of one more request to finish.
 * `waitMs` is for a new version of a site whose old one may still answer.
 */
export async function checkSiteUntilFine(
  url: string,
  {
    isListed = false,
    waitMs = 0,
    forMs = 60_000,
    pauseMs = 5_000,
    requestTimeoutMs = 10_000,
  } = {},
): Promise<string[]> {
  if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
  const end = Date.now() + forMs;
  for (;;) {
    const problems = await checkSite(url, {
      isListed,
      requestTimeoutMs,
      until: end + requestTimeoutMs,
    });
    if (problems.length === 0) return problems;
    // One more, because a timer can end a millisecond early.
    const pause = Math.min(pauseMs, end - Date.now() + 1);
    if (pause > 0) await new Promise((resolve) => setTimeout(resolve, pause));
    if (Date.now() >= end) return problems;
  }
}
