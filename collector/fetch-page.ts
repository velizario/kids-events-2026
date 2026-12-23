// Fetches the pages of a source slowly and under our own name. Anything but a
// normal answer is an error: we neither try again nor work around a refusal.
import { setTimeout as sleep } from "node:timers/promises";

export type FetchPage = (url: string) => Promise<string>;

const USER_AGENT = "KidsEventsSofia/1.0";
const REDIRECTS = [301, 302, 303, 307, 308];
const MOST_REDIRECTS = 3;

/**
 * Returns the function that fetches one page as text, for one collection: it
 * keeps the pause between requests and never requests a page twice. Wait for
 * each page before asking for the next. `origins` are the only addresses it
 * asks, such as "https://example.org".
 */
export function createPageFetcher({
  origins,
  pauseMs = 5_000,
  timeoutMs = 30_000,
  maxBytes = 5_000_000,
}: {
  origins: string[];
  pauseMs?: number;
  timeoutMs?: number;
  maxBytes?: number;
}): FetchPage {
  const requested = new Set<string>();
  let previousEnd: number | undefined;

  /** One request, with its whole body read. */
  async function request(url: URL): Promise<Answer> {
    if (!origins.includes(url.origin)) {
      throw new Error(`${url} isn't an address of the source`);
    }
    // What follows # never reaches the site, so it's the same page.
    url.hash = "";
    if (requested.has(url.href)) {
      throw new Error(`${url} was already requested`);
    }
    requested.add(url.href);

    if (previousEnd !== undefined) {
      await sleep(Math.max(0, previousEnd + pauseMs - performance.now()));
    }
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT },
        redirect: "manual",
        signal,
      });
      return await readAnswer(response, url, maxBytes);
    } catch (error) {
      if (signal.aborted) {
        throw new Error(
          `${url}: no whole answer within ${timeoutMs / 1000} seconds`,
          { cause: error },
        );
      }
      // `fetch` itself only says "fetch failed".
      if (error instanceof TypeError && error.cause instanceof Error) {
        const { message, code } = error.cause as NodeJS.ErrnoException;
        throw new Error(`${url}: ${message || code}`, { cause: error });
      }
      throw error;
    } finally {
      previousEnd = performance.now();
    }
  }

  return async (address) => {
    let url = new URL(address);
    for (let redirects = 0; redirects <= MOST_REDIRECTS; redirects += 1) {
      const answer = await request(url);
      if ("text" in answer) return answer.text;
      url = answer.redirectsTo;
    }
    throw new Error(`${address}: more than ${MOST_REDIRECTS} redirects`);
  };
}

type Answer = { text: string } | { redirectsTo: URL };

async function readAnswer(
  response: Response,
  url: URL,
  maxBytes: number,
): Promise<Answer> {
  if (response.status !== 200) {
    await response.body?.cancel();
    if (!REDIRECTS.includes(response.status)) {
      throw new Error(`${url}: answered ${response.status} instead of 200`);
    }
    const location = response.headers.get("Location");
    if (!location || !URL.canParse(location, url.href)) {
      throw new Error(`${url}: a redirect without an address`);
    }
    return { redirectsTo: new URL(location, url) };
  }

  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new Error(`${url}: larger than ${maxBytes} bytes`);
    }
    chunks.push(chunk);
  }
  const contentType = response.headers.get("Content-Type") ?? "";
  return { text: decode(Buffer.concat(chunks), contentType, url) };
}

/** Decodes by the encoding in the header, or else the one in the page. */
function decode(body: Buffer, contentType: string, url: URL): string {
  const charset = /charset\s*=\s*["']?([^\s"'/>;]+)/i;
  // Every encoding we can meet writes the tag itself in the same bytes.
  const metaTags = body.toString("latin1").match(/<meta\s[^>]*>/gi) ?? [];
  const encoding = [contentType, ...metaTags]
    .map((text) => charset.exec(text)?.[1])
    .find((found) => found !== undefined);
  if (!encoding) throw new Error(`${url}: doesn't say its encoding`);

  try {
    // `fatal`: a wrong encoding must not become unreadable text on our site.
    return new TextDecoder(encoding, { fatal: true }).decode(body);
  } catch (error) {
    throw new Error(`${url}: can't be read as "${encoding}"`, { cause: error });
  }
}
