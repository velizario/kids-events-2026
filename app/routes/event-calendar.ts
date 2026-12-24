import { calendarFile } from "../domain/calendar";
import { loadEventDetails } from "../lib/event-details.server";
import { texts } from "../texts/bg";
import type { Route } from "./+types/event-calendar";

/** One of an event's remaining performances, to add to a calendar. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const asOf = new Date();
  const loaded = await loadEventDetails(request, params.eventId, asOf);
  if (loaded.status === "failed") return answer(503);
  if (loaded.status === "notFound") return answer(404);

  // Compared as text: the page's links carry the starts as they were read.
  const start = new URL(request.url).searchParams.get("start");
  const performance = loaded.event.performances.find(
    ({ startsAt }) => startsAt === start,
  );
  if (!performance || loaded.event.isCancelled) return answer(404);

  const file = calendarFile(loaded.event, performance, {
    city: texts.city,
    pageUrl: new URL(`/events/${loaded.event.eventId}`, request.url).href,
    madeAt: asOf,
  });
  // No Content-Disposition: an iPhone only offers to add a file that isn't
  // marked as a download.
  return answer(200, file, { "Content-Type": "text/calendar; charset=utf-8" });
}

function answer(
  status: number,
  body: string | null = null,
  headers: Record<string, string> = {},
) {
  return new Response(body, {
    status,
    headers: { ...headers, "Cache-Control": "no-store" },
  });
}
