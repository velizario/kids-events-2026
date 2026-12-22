import { EventsLoadError, fetchEventPage } from "./events.server";
import { logFailure } from "./log.server";
import { createSupabaseClient, DATABASE_TIMEOUT_MS } from "./supabase.server";

/**
 * One page of the cards that are upcoming at `asOf`, for answering `request`.
 * Gives null if they can't be loaded in time; the cause is then already logged.
 */
export async function loadEventPage(request: Request, page: number, asOf: Date) {
  try {
    return await fetchEventPage(
      createSupabaseClient(),
      page,
      asOf,
      AbortSignal.timeout(DATABASE_TIMEOUT_MS),
    );
  } catch (error) {
    logFailure(request, {
      event: "event_list_failed",
      code: error instanceof EventsLoadError ? error.code : undefined,
      reason:
        (error instanceof Error && error.message) || "unexpected answer",
    });
    return null;
  }
}
