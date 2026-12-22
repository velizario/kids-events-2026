import type { EventCard } from "../domain/event-card";
import type { LoadedPages } from "../domain/event-list";

// Raise the number when the shape of the list or of a card changes: a tab can
// outlive a release.
const KEY = "event-list:v1:";

/** An event can have a card on each of several days. */
export type OpenedCard = Pick<EventCard, "eventId" | "day">;

export type SavedList = LoadedPages & {
  /** The page that was opened, from which loading went on to `page`. */
  firstPage: number;
  /** The moment the list was made for. */
  asOf: string;
  openedCard: OpenedCard | null;
};

/** The address of a list in the form under which it is saved. */
export function listAddress({
  pathname,
  search,
}: {
  pathname: string;
  search: string;
}): string {
  return pathname + search;
}

/** Keeps the list of an address until the tab is closed, if the browser can. */
export function saveList(address: string, list: SavedList): void {
  try {
    sessionStorage.setItem(KEY + address, JSON.stringify(list));
  } catch {
    // Blocked or full: the list then starts from its first page.
  }
}

/** The list saved for an address, or null when there is none that is usable. */
export function readSavedList(address: string): SavedList | null {
  try {
    const saved: unknown = JSON.parse(
      sessionStorage.getItem(KEY + address) ?? "null",
    );
    return isSavedList(saved) ? saved : null;
  } catch {
    return null;
  }
}

/** The version in the key vouches for the cards themselves. */
function isSavedList(value: unknown): value is SavedList {
  if (typeof value !== "object" || value === null) return false;
  const list = value as Partial<Record<keyof SavedList, unknown>>;
  return (
    Array.isArray(list.cards) &&
    typeof list.hasMore === "boolean" &&
    Number.isInteger(list.page) &&
    Number.isInteger(list.firstPage) &&
    typeof list.asOf === "string" &&
    !Number.isNaN(Date.parse(list.asOf)) &&
    typeof list.openedCard === "object"
  );
}
