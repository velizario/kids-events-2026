import { useCallback, useEffect, useRef } from "react";
import { useRevalidator } from "react-router";

import { isOutdated } from "../domain/event-list";

/**
 * Loads an old list again when a parent returns to it. `justTried` is true
 * when the list on the screen is what a refresh has just given, even if that
 * failed: then there is nothing to check until the next return.
 */
export function useListRefresh(asOf: string, justTried: boolean) {
  const { revalidate, state } = useRevalidator();
  // Signs of one return come together, before React can render `state`.
  const running = useRef(false);

  const refresh = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      await revalidate();
    } finally {
      running.current = false;
    }
  }, [revalidate]);

  useEffect(() => {
    function check() {
      if (document.visibilityState !== "visible") return;
      if (isOutdated(asOf, new Date())) void refresh();
    }
    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) check();
    }

    // A browser can open a tab again from its own copy of the page.
    if (!justTried) check();
    document.addEventListener("visibilitychange", check);
    addEventListener("pageshow", handlePageShow);
    addEventListener("focus", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      removeEventListener("pageshow", handlePageShow);
      removeEventListener("focus", check);
    };
  }, [asOf, justTried, refresh]);

  return { refreshing: state === "loading", refresh };
}
