import type { SupabaseClient } from "@supabase/supabase-js";

import { sofiaDay, type EventDetails } from "../domain/event-details";
import { isEventId } from "../domain/event-id";
import type { Database } from "./database.types";
import {
  causeOf,
  EventsLoadError,
  toFacts,
  toPerformance,
  type FactsRow,
  type PerformanceRow,
} from "./events.server";
import { logFailure } from "./log.server";
import { createSupabaseClient, DATABASE_TIMEOUT_MS } from "./supabase.server";

// What the function really returns; the generated types say that nothing in it
// is ever null.
export type DetailsRow = FactsRow & {
  description: string | null;
  venue: string | null;
  address: string | null;
  organiser: string | null;
  organiser_url: string | null;
  last_performance: PerformanceRow | null;
  checked_at: string | null;
  is_cancelled: boolean;
};

type LoadedEvent =
  | { status: "found"; event: EventDetails }
  | { status: "notFound" }
  | { status: "failed" };

/**
 * One event with its performances that remain at `asOf`, for answering
 * `request`. The ID may be anything a visitor put in the address. "notFound"
 * covers unpublished events too. The cause of "failed" is already logged.
 */
export async function loadEventDetails(
  request: Request,
  eventId: string,
  asOf: Date,
): Promise<LoadedEvent> {
  if (!isEventId(eventId)) return { status: "notFound" };

  try {
    const event = await fetchEventDetails(
      createSupabaseClient(),
      eventId,
      asOf,
      AbortSignal.timeout(DATABASE_TIMEOUT_MS),
    );
    return event ? { status: "found", event } : { status: "notFound" };
  } catch (error) {
    logFailure(request, { event: "event_details_failed", ...causeOf(error) });
    return { status: "failed" };
  }
}

async function fetchEventDetails(
  client: SupabaseClient<Database>,
  eventId: string,
  asOf: Date,
  signal: AbortSignal,
): Promise<EventDetails | null> {
  const { data, error } = await client
    .rpc("event_details", { wanted_id: eventId, as_of: asOf.toISOString() })
    .abortSignal(signal);
  if (error) {
    throw new EventsLoadError(error);
  }

  const [row] = data as DetailsRow[];
  return row ? toDetails(row) : null;
}

export function toDetails(row: DetailsRow): EventDetails {
  return {
    ...toFacts(row),
    description: row.description,
    venue: row.venue,
    address: row.address,
    organiser: row.organiser,
    organiserUrl: row.organiser_url,
    lastPerformance: row.last_performance && toPerformance(row.last_performance),
    lastCheckedOn: row.checked_at && sofiaDay(row.checked_at),
    ...(row.is_cancelled && { isCancelled: true }),
  };
}
