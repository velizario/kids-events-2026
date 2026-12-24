import type { EventCard, EventPerformance } from "./event-card";

/** What an event's own page shows. A detail that isn't known is null. */
export type EventDetails = Omit<EventCard, "day"> & {
  description: string | null;
  /** The name of the place, such as a theatre. */
  venue: string | null;
  address: string | null;
  organiser: string | null;
  organiserUrl: string | null;
  /** The one with the latest start, even if it is over; null if it has none. */
  lastPerformance: EventPerformance | null;
  /**
   * The Sofia date of the last check at the source, as YYYY-MM-DD; null if the
   * event wasn't collected.
   */
  lastCheckedOn: string | null;
  /** It doesn't take place. Its dates stay, so that parents recognise it. */
  isCancelled?: true;
};

export type PerformanceDay = {
  /** The date in Sofia, as YYYY-MM-DD. */
  day: string;
  performances: EventPerformance[];
};

/** Performances by the day they start in Sofia, in the order received. */
export function groupPerformancesByDay(
  performances: EventPerformance[],
): PerformanceDay[] {
  const days = new Map<string, EventPerformance[]>();
  for (const performance of performances) {
    const day = sofiaDay(performance.startsAt);
    const sameDay = days.get(day);
    if (sameDay) sameDay.push(performance);
    else days.set(day, [performance]);
  }
  return Array.from(days, ([day, performances]) => ({ day, performances }));
}

const sofiaDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Sofia",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The date of an ISO 8601 moment in Sofia, as YYYY-MM-DD. */
export function sofiaDay(moment: string): string {
  const parts = sofiaDate.formatToParts(new Date(moment));
  const part = (type: "year" | "month" | "day") =>
    parts.find((p) => p.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
