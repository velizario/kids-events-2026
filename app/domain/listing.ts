// What search engines may list once the site is listed. A new page isn't among
// it until it is added here.
import { isEventId } from "./event-id";

const PAGES = ["/privacy", "/submit-event", "/terms"];
/** What makes the home page a part of the list. */
const LIST_PARAMETERS = ["page", "day", "time", "age", "category", "area", "price"];

/** Whether the answer with this status to a request may be listed. */
export function mayBeListed(
  { url, method }: Pick<Request, "url" | "method">,
  status: number,
): boolean {
  if (status !== 200 || (method !== "GET" && method !== "HEAD")) return false;
  const { pathname, searchParams } = new URL(url);
  if (pathname === "/") {
    return !LIST_PARAMETERS.some((name) => searchParams.has(name));
  }
  const eventId = /^\/events\/([^/]+)$/.exec(pathname)?.[1];
  return eventId ? isEventId(eventId) : PAGES.includes(pathname);
}
