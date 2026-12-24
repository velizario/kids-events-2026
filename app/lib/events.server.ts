import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PAGE_SIZE,
  type EventCard,
  type EventCategory,
  type EventPerformance,
} from "../domain/event-card";
import { sofiaDay } from "../domain/event-details";
import {
  AREA_NAMES,
  type EventFilters,
  NO_FILTERS,
} from "../domain/event-filters";
import type { Database } from "./database.types";

type CardsFunction =
  Database["public"]["Functions"]["upcoming_event_cards"];
type GeneratedRow = CardsFunction["Returns"][number];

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
  /** The last check at the source, if that is too long ago. */
  unchecked_since: string | null;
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
 * One page of the cards that are upcoming at `asOf` and that the filters allow;
 * the first page is 1. Those that may not match come after all that do.
 * Throws if they can't be loaded, so that a failure never looks like no events.
 */
export async function fetchEventPage(
  client: SupabaseClient<Database>,
  page: number,
  asOf: Date,
  signal?: AbortSignal,
  filters: EventFilters = NO_FILTERS,
): Promise<{ cards: EventCard[]; hasMore: boolean }> {
  const query = client.rpc("upcoming_event_cards", {
    as_of: asOf.toISOString(),
    // One more than is shown, to learn whether there is a next page.
    page_size: PAGE_SIZE + 1,
    page_offset: (page - 1) * PAGE_SIZE,
    ...toInputs(filters),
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

/** Only what is chosen: the database function allows everything else. */
function toInputs({
  days,
  times,
  age,
  categories,
  area,
  price,
}: EventFilters): Partial<CardsFunction["Args"]> {
  return {
    ...(days.length > 0 && { on_weekdays: days }),
    ...(times.length > 0 && { at_times: times }),
    ...(age !== null && { for_age: age }),
    ...(categories.length > 0 && { in_categories: categories }),
    ...(area !== null && { in_area: AREA_NAMES[area] }),
    ...(price !== null && { price_limit: price === "free" ? 0 : Number(price) }),
  };
}

function toCard(row: CardRow): EventCard {
  return {
    ...toFacts(row),
    day: row.day,
    ...(row.is_match === false && { unsure: true }),
  };
}

export function toFacts(row: FactsRow): Omit<EventCard, "day" | "unsure"> {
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
    ...(row.unchecked_since && {
      uncheckedSince: sofiaDay(row.unchecked_since),
    }),
  };
}

export function toPerformance(row: PerformanceRow): EventPerformance {
  return { startsAt: row.starts_at, endsAt: row.ends_at };
}
