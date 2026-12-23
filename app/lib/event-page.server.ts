import type { EventFilters } from "../domain/event-filters";
import { causeOf, fetchEventPage } from "./events.server";
import { logFailure } from "./log.server";
import { createSupabaseClient, DATABASE_TIMEOUT_MS } from "./supabase.server";

/**
 * One page of the cards that are upcoming at `asOf` and that the filters allow,
 * for answering `request`.
 * Gives null if they can't be loaded in time; the cause is then already logged.
 */
export async function loadEventPage(
  request: Request,
  page: number,
  asOf: Date,
  filters: EventFilters,
) {
  try {
    return await fetchEventPage(
      createSupabaseClient(),
      page,
      asOf,
      AbortSignal.timeout(DATABASE_TIMEOUT_MS),
      filters,
    );
  } catch (error) {
    logFailure(request, { event: "event_list_failed", ...causeOf(error) });
    return null;
  }
}
