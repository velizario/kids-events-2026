// What the site counts. It looks at a request only for that, and stores nothing
// about it.
import { isEventId } from "./event-id";
import { LISTED_PAGES } from "./listing";

/** What a program that isn't a person's browser calls itself. */
const ROBOT = /bot|crawl|spider|slurp|preview|lighthouse|headless|archive|monitor/i;

/** As far as the request tells. Every browser says that it is "Mozilla". */
export function isFromBrowser(headers: Headers): boolean {
  const name = headers.get("User-Agent") ?? "";
  return name.startsWith("Mozilla/") && !ROBOT.test(name);
}

/**
 * What the answer with this status to a request adds to the day's totals: a view
 * of the list or of an event, and a visit if it came from outside the site.
 */
export function countedKinds(
  { url, method, headers }: Pick<Request, "url" | "method" | "headers">,
  status: number,
): ("visit" | "view")[] {
  if (method !== "GET" || status !== 200 || !isFromBrowser(headers)) return [];
  const purpose = headers.get("Sec-Purpose") ?? headers.get("Purpose") ?? "";
  if (purpose.includes("prefetch")) return [];

  const { pathname, origin } = new URL(url);
  // What the site asks for when it opens an event in place.
  const [, eventId, inPlace] =
    /^\/events\/([^/.]+)(\.data)?$/.exec(pathname) ?? [];
  const isEvent = eventId !== undefined && isEventId(eventId);
  if (inPlace) return isEvent ? ["view"] : [];
  if (!isEvent && !LISTED_PAGES.includes(pathname)) return [];

  return [
    ...(isFromOutside(headers, origin) ? ["visit" as const] : []),
    ...(isEvent || pathname === "/" ? ["view" as const] : []),
  ];
}

function isFromOutside(headers: Headers, origin: string): boolean {
  const from = headers.get("Sec-Fetch-Site");
  if (from !== null) return from !== "same-origin";
  const referer = headers.get("Referer") ?? "";
  return !URL.canParse(referer) || new URL(referer).origin !== origin;
}
