// What a parent can filter the event list by, and how that is written in an
// address. Such addresses get bookmarked and shared, so the words in them must
// not change.
import type { EventCategory } from "./event-card";

/** Days of the week as in ISO 8601: 1 is Monday and 7 is Sunday. */
export const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export const TIMES = ["morning", "afternoon", "evening"] as const;
export const AGES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export const CATEGORIES = [
  "theatre",
  "workshop",
  "concert",
  "museum",
  "festival",
  "sport",
  "other",
] as const satisfies EventCategory[];
/** Free, or the highest price in euro. */
export const PRICES = ["free", "10", "20"] as const;

/** Sofia's districts: how an address and how an event's area names them. */
export const AREA_NAMES = {
  bankya: "Банкя",
  vitosha: "Витоша",
  vrabnitsa: "Връбница",
  vazrazhdane: "Възраждане",
  izgrev: "Изгрев",
  ilinden: "Илинден",
  iskar: "Искър",
  "krasna-polyana": "Красна поляна",
  "krasno-selo": "Красно село",
  kremikovtsi: "Кремиковци",
  lozenets: "Лозенец",
  lyulin: "Люлин",
  mladost: "Младост",
  nadezhda: "Надежда",
  "novi-iskar": "Нови Искър",
  oborishte: "Оборище",
  "ovcha-kupel": "Овча купел",
  pancharevo: "Панчарево",
  poduyane: "Подуяне",
  serdika: "Сердика",
  slatina: "Слатина",
  sredets: "Средец",
  studentski: "Студентски",
  triaditsa: "Триадица",
} as const;
export type Area = keyof typeof AREA_NAMES;
export const AREAS = Object.keys(AREA_NAMES) as Area[];

/** An empty list or null means no choice. */
export type EventFilters = {
  days: (typeof DAYS)[number][];
  times: (typeof TIMES)[number][];
  age: (typeof AGES)[number] | null;
  categories: EventCategory[];
  area: Area | null;
  price: (typeof PRICES)[number] | null;
};

export const NO_FILTERS: EventFilters = {
  days: [],
  times: [],
  age: null,
  categories: [],
  area: null,
  price: null,
};

/** Common choices, in the order in which the page offers them. */
export const SHORTCUTS = {
  weekend: { ...NO_FILTERS, days: [6, 7] },
  free: { ...NO_FILTERS, price: "free" },
  morning: { ...NO_FILTERS, times: ["morning"] },
} satisfies Record<string, EventFilters>;
export type Shortcut = keyof typeof SHORTCUTS;

/** The shortcut that stands for exactly these filters, or null. */
export function chosenShortcut(filters: EventFilters): Shortcut | null {
  const names = Object.keys(SHORTCUTS) as Shortcut[];
  const query = filterQuery(filters);
  return names.find((name) => filterQuery(SHORTCUTS[name]) === query) ?? null;
}

/**
 * The filters in an address, or null if one has a value that isn't offered. An
 * empty value is no choice: a form without scripts sends those too.
 */
export function parseFilters(query: URLSearchParams): EventFilters | null {
  const days = chosen(query, "day", DAYS);
  const times = chosen(query, "time", TIMES);
  const ages = chosen(query, "age", AGES);
  const categories = chosen(query, "category", CATEGORIES);
  const areas = chosen(query, "area", AREAS);
  const prices = chosen(query, "price", PRICES);
  if (!days || !times || !ages || !categories || !areas || !prices) return null;

  const hasTwoOfOne = ["age", "area", "price"].some(
    (name) => stated(query, name).length > 1,
  );
  if (hasTwoOfOne) return null;

  return {
    days,
    times,
    age: ages[0] ?? null,
    categories,
    area: areas[0] ?? null,
    price: prices[0] ?? null,
  };
}

function stated(query: URLSearchParams, name: string): string[] {
  return query.getAll(name).filter((value) => value !== "");
}

/** Each chosen option once, in the order in which they are offered. */
function chosen<Option extends string | number>(
  query: URLSearchParams,
  name: string,
  options: readonly Option[],
): Option[] | null {
  const values = stated(query, name);
  const known = options.map(String);
  if (values.some((value) => !known.includes(value))) return null;
  return options.filter((option) => values.includes(String(option)));
}

/**
 * The filters as the query of an address, without the question mark; empty when
 * nothing is chosen. The same choice always gives the same text.
 */
export function filterQuery(filters: EventFilters): string {
  const { days, times, age, categories, area, price } = filters;
  const query = new URLSearchParams();
  for (const day of days) query.append("day", String(day));
  for (const time of times) query.append("time", time);
  if (age !== null) query.append("age", String(age));
  for (const category of categories) query.append("category", category);
  if (area !== null) query.append("area", area);
  if (price !== null) query.append("price", price);
  return query.toString();
}

/** The address of a page of the list; the first one has no page number. */
export function listHref(filters: EventFilters, page = 1): string {
  const query = [filterQuery(filters), page > 1 && `page=${page}`]
    .filter(Boolean)
    .join("&");
  return query ? `/?${query}` : "/";
}
