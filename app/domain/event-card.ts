// What one card of the event list holds: an event on one day. The browser gets
// cards as JSON, so this file stays outside the server code.

/** How many cards are loaded at a time. */
export const PAGE_SIZE = 25;

export type EventCategory =
  | "theatre"
  | "workshop"
  | "concert"
  | "museum"
  | "festival"
  | "sport"
  | "other";

export type EventPerformance = {
  /** ISO 8601 moment in UTC. */
  startsAt: string;
  endsAt: string | null;
};

export type EventCard = {
  eventId: string;
  /** The date in Sofia, as YYYY-MM-DD. */
  day: string;
  title: string;
  category: EventCategory;
  area: string | null;
  ageMin: number | null;
  ageMax: number | null;
  priceMin: number | null;
  priceMax: number | null;
  performances: EventPerformance[];
  /**
   * The Sofia date of the last check at the source, as YYYY-MM-DD. Set only when
   * that is so long ago that the event may have changed.
   */
  uncheckedSince?: string;
  /**
   * Set when a parent filtered by a detail that this event doesn't state, so it
   * may not match.
   */
  unsure?: true;
};
