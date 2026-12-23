import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PAGE_SIZE,
  type EventCard,
  type EventCategory,
  type EventPerformance,
} from "../domain/event-card";
import type { Database } from "./database.types";

type GeneratedRow =
  Database["public"]["Functions"]["upcoming_event_cards"]["Returns"][number];

export type PerformanceRow = { starts_at: string; ends_at: string | null };

// The generated types say that a function's columns are never null and know
// nothing about what is inside them. This is what the functions really return;
// the category is limited by a check constraint on the table.

/** What the rows of a card and of an event's own page have in common. */
export type FactsRow = Pick<GeneratedRow, "event_id" | "title"> & {
  category: EventCategory;
  area: string | null;
  age_min: number | null;
  age_max: number | null;
  price_min: number | null;
  price_max: number | null;
  performances: PerformanceRow[];
};

type CardRow = FactsRow & Pick<GeneratedRow, "day" | "is_match">;

export class EventsLoadError extends Error {
  readonly code: string;

  constructor({ code, message }: { code: string; message: string }) {
    super(message);
    this.name = "EventsLoadError";
    this.code = code;
  }
}

/** What the log says about a failed load. */
export function causeOf(error: unknown) {
  return {
    code: error instanceof EventsLoadError ? error.code : undefined,
    reason: (error instanceof Error && error.message) || "unexpected answer",
  };
}

/**
 * One page of the cards that are upcoming at `asOf`; the first page is 1.
 * Throws if they can't be loaded, so that a failure never looks like no events.
 */
export async function fetchEventPage(
  client: SupabaseClient<Database>,
  page: number,
  asOf: Date,
  signal?: AbortSignal,
): Promise<{ cards: EventCard[]; hasMore: boolean }> {
  const query = client.rpc("upcoming_event_cards", {
    as_of: asOf.toISOString(),
    // One more than is shown, to learn whether there is a next page.
    page_size: PAGE_SIZE + 1,
    page_offset: (page - 1) * PAGE_SIZE,
  });
  if (signal) {
    query.abortSignal(signal);
  }

  const { data, error } = await query;
  if (error) {
    throw new EventsLoadError(error);
  }

  const rows = data as CardRow[];
  return {
    cards: rows.slice(0, PAGE_SIZE).map(toCard),
    hasMore: rows.length > PAGE_SIZE,
  };
}

function toCard(row: CardRow): EventCard {
  return { ...toFacts(row), day: row.day };
}

export function toFacts(row: FactsRow): Omit<EventCard, "day"> {
  return {
    eventId: row.event_id,
    title: row.title,
    category: row.category,
    area: row.area,
    ageMin: row.age_min,
    ageMax: row.age_max,
    priceMin: row.price_min,
    priceMax: row.price_max,
    performances: row.performances.map(toPerformance),
  };
}

export function toPerformance(row: PerformanceRow): EventPerformance {
  return { startsAt: row.starts_at, endsAt: row.ends_at };
}
