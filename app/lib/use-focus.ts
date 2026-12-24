import { useEffect, useRef, useState } from "react";

import { useScriptsRun } from "./use-scripts-run";

/**
 * Moves the focus to what is new after each answer of the server. On a page that
 * comes from the server, `autofocus` does it instead.
 */
export function useFocusAfterAnswer(answer: unknown, focusId: string | null) {
  const handled = useRef(answer);
  useEffect(() => {
    if (answer === handled.current) return;
    handled.current = answer;
    if (focusId) document.getElementById(focusId)?.focus();
  }, [answer, focusId]);
}

/**
 * For the heading of a page that the site opens by itself: the browser doesn't
 * announce that as a new page, so the heading gets the focus.
 */
export function useHeadingFocus() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Scripts don't run yet at the first render of a page from the server.
  const [openedInPlace] = useState(useScriptsRun());

  useEffect(() => {
    if (openedInPlace) headingRef.current?.focus();
  }, [openedInPlace]);
  return headingRef;
}
