import { isFromBrowser } from "../domain/visit";
import { countAfterAnswer } from "../lib/count-visits.server";
import type { Route } from "./+types/count-click";

const answer = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export const loader = () => answer(404);

/** An event's page says that somebody follows the link to the organiser. */
export function action({ request }: Route.ActionArgs) {
  const isOwn =
    request.headers.get("Origin") === new URL(request.url).origin;
  if (request.method !== "POST" || !isOwn) return answer(403);
  if (isFromBrowser(request.headers)) countAfterAnswer(request, ["click"]);
  return answer(204);
}
