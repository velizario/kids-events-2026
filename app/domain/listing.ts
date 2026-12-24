// What search engines may list once the site is listed. A new page isn't among
// it until it is added here.
import { isEventId } from "./event-id";

/** Besides the pages of events. */
export const LISTED_PAGES = ["/", "/submit-event", "/terms", "/privacy"];
/** What makes the home page a part of the list. */
const LIST_PARAMETERS = [
  "page",
  "day",
  "time",
  "age",
  "category",
  "area",
  "price",
];

/** Whether the home page shows its list from the start and without filters. */
export function isWholeList(query: URLSearchParams): boolean {
  return !LIST_PARAMETERS.some((name) => query.has(name));
}

/** Whether the answer with this status to a request may be listed. */
export function mayBeListed(
  { url, method }: Pick<Request, "url" | "method">,
  status: number,
): boolean {
  if (status !== 200 || (method !== "GET" && method !== "HEAD")) return false;
  const { pathname, searchParams } = new URL(url);
  if (pathname === "/") return isWholeList(searchParams);
  const eventId = /^\/events\/([^/]+)$/.exec(pathname)?.[1];
  return eventId ? isEventId(eventId) : LISTED_PAGES.includes(pathname);
}
