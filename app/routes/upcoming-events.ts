import { parseFilters } from "../domain/event-filters";
import { parseMoment } from "../domain/moment";
import { parsePageNumber } from "../domain/page-number";
import { loadEventPage } from "../lib/event-page.server";
import type { Route } from "./+types/upcoming-events";

/** More cards of the event list, as data for a page that is being scrolled. */
export async function loader({ request }: Route.LoaderArgs) {
  const query = new URL(request.url).searchParams;
  const page = parsePageNumber(query.get("page") ?? "");
  const asOf = parseMoment(query.get("from") ?? "", new Date());
  const filters = parseFilters(query);
  if (page === null || asOf === null || filters === null) {
    return answer(404, { error: "not_found" });
  }

  const loaded = await loadEventPage(request, page, asOf, filters);
  if (loaded === null) return answer(503, { error: "unavailable" });

  return answer(200, loaded);
}

function answer(status: number, body: object) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
