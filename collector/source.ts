// What a source is, and what its reader gives to the collection. Each source
// has a reader of its own (docs/adr/0002-event-collection.md).

/** `month` is 1 to 12. */
export type Month = { year: number; month: number };

/** Something that is on a page but not for our site. */
export type Skipped = { title: string; reason: string; startsAt?: string };

/** One event in one place, as `store_collection` in the database takes it. */
export type CollectedEvent = {
  key: string;
  title: string;
  category: "theatre" | "workshop" | "concert";
  area: null;
  age_min: number | null;
  description: string | null;
  venue: string;
  address: string;
  organiser: string;
  organiser_url: string;
  /** Sofia times, such as "2027-01-10T11:00". */
  performances: string[];
};

export type Log = (message: string, details?: Record<string, unknown>) => void;

/** What a reader works with. */
export type Reading = {
  /**
   * Fetches a page, once a collection, and gives its text to `reader`. An
   * error of `reader` names the page.
   */
  read: <T>(url: string, reader: (html: string) => T) => Promise<T>;
  /** The months to collect, from the current one on. */
  months: Month[];
  /** Sofia time, such as "2027-01-10T11:00". What started before is left out. */
  startedAt: string;
  log: Log;
};

export type Source = {
  /** Also the name in the database, so it must never change. */
  name: string;
  /** The record's path in the repository. */
  record: string;
  /**
   * The day on which the source allowed this, as its record says. Null until
   * then: nothing is collected, even if the source is switched on.
   */
  permittedOn: string | null;
  /** The only addresses that a collection asks. */
  origins: string[];
  /** Everything for our site in these months, or an error. */
  readEvents: (reading: Reading) => Promise<CollectedEvent[]>;
};

/**
 * One event for each key: the details of the first one, and all dates, each
 * once and in order.
 */
export function groupDates(events: CollectedEvent[]): CollectedEvent[] {
  const byKey = new Map<string, CollectedEvent>();
  for (const event of events) {
    const first = byKey.get(event.key) ?? event;
    const dates = new Set([...first.performances, ...event.performances]);
    byKey.set(event.key, { ...first, performances: [...dates].sort() });
  }
  return [...byKey.values()];
}

/** Logs each skipped title once for each reason, with the number of times. */
export function logSkipped(skipped: Skipped[], log: Log) {
  const byTitle = new Map<
    string,
    { title: string; reason: string; performances: number }
  >();
  for (const { title, reason } of skipped) {
    const key = JSON.stringify([title, reason]);
    const same = byTitle.get(key);
    if (same) same.performances += 1;
    else byTitle.set(key, { title, reason, performances: 1 });
  }
  for (const details of byTitle.values()) log("Skipped", details);
}
