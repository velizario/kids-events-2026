import { useEffect, useReducer, useRef, useState } from "react";

import type { EventCard } from "../domain/event-card";
import { type EventFilters, filterQuery } from "../domain/event-filters";
import { eventListReducer, startEventList } from "../domain/event-list";

const ANSWER_TIMEOUT_MS = 10_000;

/** One screen: loading starts when the end of the list is this near. */
const LOAD_AHEAD = "0px 0px 100% 0px";

type LoadedPage = { cards: EventCard[]; hasMore: boolean };

/**
 * The event list of a page, which loads more by itself while a parent scrolls.
 * `endRef` marks the end of the list. After a failed load nothing happens until
 * `tryAgain` is called. `addedCount` is what the last load added, or null
 * before the first load.
 */
export function useEventList(
  firstPage: LoadedPage & { page: number; asOf: string },
  filters: EventFilters,
) {
  const chosen = filterQuery(filters);
  const { asOf } = firstPage;
  const [list, dispatch] = useReducer(
    eventListReducer,
    firstPage,
    startEventList,
  );
  const [countBeforeLoad, setCountBeforeLoad] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { status, nextPage } = list;
  const cardCount = list.cards.length;

  // An observer reports only changes, but a new one always reports first where
  // the end is now. So each time the list is ready again there is a new one.
  useEffect(() => {
    if (status !== "ready" || !endRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.at(-1)?.isIntersecting) return;
        setCountBeforeLoad(cardCount);
        dispatch({ type: "loadStarted" });
      },
      { rootMargin: LOAD_AHEAD },
    );
    observer.observe(endRef.current);
    return () => observer.disconnect();
  }, [status, cardCount]);

  useEffect(() => {
    if (status !== "loading") return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), ANSWER_TIMEOUT_MS);
    let left = false;

    fetchPage(nextPage, asOf, chosen, controller.signal)
      .then(
        (loaded) =>
          ({ type: "pageArrived", page: nextPage, ...loaded }) as const,
        () => ({ type: "loadFailed", page: nextPage }) as const,
      )
      .then((action) => {
        clearTimeout(timeout);
        if (!left) dispatch(action);
      });

    return () => {
      left = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [status, nextPage, asOf, chosen]);

  return {
    list,
    addedCount: countBeforeLoad === null ? null : cardCount - countBeforeLoad,
    endRef,
    tryAgain: () => dispatch({ type: "loadStarted" }),
  };
}

async function fetchPage(
  page: number,
  asOf: string,
  chosen: string,
  signal: AbortSignal,
): Promise<LoadedPage> {
  const query = new URLSearchParams(chosen);
  query.set("page", String(page));
  query.set("from", asOf);
  const response = await fetch(`/upcoming-events?${query}`, { signal });
  if (response.status !== 200) throw new Error(`status ${response.status}`);
  return response.json();
}
