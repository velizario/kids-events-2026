import type { EventCard } from "./event-card";
import { MAX_PAGE } from "./page-number";

export type EventDay = {
  /** The date in Sofia, as YYYY-MM-DD. */
  day: string;
  cards: EventCard[];
};

/** Days and their cards stay in the order in which the cards were received. */
export function groupByDay(cards: EventCard[]): EventDay[] {
  const days = new Map<string, EventCard[]>();
  for (const card of cards) {
    const sameDay = days.get(card.day);
    if (sameDay) sameDay.push(card);
    else days.set(card.day, [card]);
  }
  return Array.from(days, ([day, cards]) => ({ day, cards }));
}

/**
 * The cards shown so far and what can happen next. "limit" is not "finished":
 * there are more events, but their page can't be asked for.
 */
export type EventList = { cards: EventCard[] } & (
  | { status: "ready" | "loading" | "failed"; nextPage: number }
  | { status: "finished" | "limit"; nextPage: null }
);

export type EventListAction =
  | { type: "loadStarted" }
  | { type: "pageArrived"; page: number; cards: EventCard[]; hasMore: boolean }
  | { type: "loadFailed"; page: number };

/** Cards of one or more pages, of which `page` is the last. */
export type LoadedPages = { cards: EventCard[]; hasMore: boolean; page: number };

/** The list as it is after showing these pages, which need not be the first. */
export function startEventList({
  cards,
  hasMore,
  page,
}: LoadedPages): EventList {
  if (!hasMore) return { status: "finished", cards, nextPage: null };
  if (page >= MAX_PAGE) return { status: "limit", cards, nextPage: null };
  return { status: "ready", cards, nextPage: page + 1 };
}

export function eventListReducer(
  list: EventList,
  action: EventListAction,
): EventList {
  if (list.nextPage === null) return list;

  if (action.type === "loadStarted") {
    return list.status === "loading" ? list : { ...list, status: "loading" };
  }

  if (list.status !== "loading" || action.page !== list.nextPage) return list;

  if (action.type === "loadFailed") return { ...list, status: "failed" };

  return startEventList({
    cards: addNewCards(list.cards, action.cards),
    hasMore: action.hasMore,
    page: action.page,
  });
}

/**
 * What `startEventList` needs to go on from here. A load that runs or has
 * failed is left out, so its page is simply the next one to load.
 */
export function loadedSoFar({ cards, status, nextPage }: EventList): LoadedPages {
  return {
    cards,
    hasMore: status !== "finished",
    // A finished list has no use for its last page, which it doesn't know.
    page: nextPage === null ? MAX_PAGE : nextPage - 1,
  };
}

/** A newly published event can push a card that is already shown onto the next page. */
function addNewCards(shown: EventCard[], arrived: EventCard[]): EventCard[] {
  const key = (card: EventCard) => `${card.eventId} ${card.day}`;
  const shownKeys = new Set(shown.map(key));
  return [...shown, ...arrived.filter((card) => !shownKeys.has(key(card)))];
}

const MAX_AGE_MS = 60 * 60 * 1000;

/** `asOf` is the moment the list was made for. */
export function isOutdated(asOf: string, now: Date): boolean {
  return now.getTime() - Date.parse(asOf) > MAX_AGE_MS;
}
