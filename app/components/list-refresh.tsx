import { useEffect, useState } from "react";

import { texts } from "../texts/bg";

/** Screen readers need a moment to find a live region on a new page. */
const REGION_KNOWN_AFTER_MS = 100;

/**
 * The notice that the list may be out of date, at the bottom of the screen
 * because the loading bar is at the top, and what screen readers hear about
 * refreshing the list.
 */
export function ListRefresh({
  result,
  attempt,
  refreshing,
  onTryAgain,
}: {
  /** How the last refresh ended, or null before the first one. */
  result: "refreshed" | "failed" | null;
  /** Different for each refresh, so that the same result is spoken again. */
  attempt: string | number;
  refreshing: boolean;
  onTryAgain: () => void;
}) {
  const [regionKnown, setRegionKnown] = useState(false);
  useEffect(() => {
    const timeout = setTimeout(
      () => setRegionKnown(true),
      REGION_KNOWN_AFTER_MS,
    );
    return () => clearTimeout(timeout);
  }, []);

  const failed = result === "failed";
  const failedText = refreshing ? texts.loadingPage : texts.listOutdated;
  const refreshedText =
    result === "refreshed" && !refreshing ? texts.listRefreshed : null;

  return (
    <>
      {failed && (
        <div className="sticky bottom-4 z-10 mx-auto mt-6 flex w-[calc(100%-2.25rem)] max-w-xl flex-wrap items-center gap-3 rounded-2xl border border-ink bg-white p-3 shadow-lg">
          <p className="grow basis-32">{failedText}</p>
          {/* Not `disabled`, which would take the focus away from it. */}
          <button
            type="button"
            onClick={onTryAgain}
            aria-disabled={refreshing}
            className="grow rounded-2xl border border-ink bg-white px-4 py-3 text-center font-bold aria-disabled:opacity-60"
          >
            {texts.tryAgain}
          </button>
        </div>
      )}
      {/* The browser tests find what is said about loading more events as the
          page's only "status", and the loading bar as the only polite region
          without a role. So this one has another role. */}
      <div role="log" aria-live="polite" className="sr-only">
        {regionKnown && (
          <span key={`${attempt} ${refreshing}`}>
            {failed ? failedText : refreshedText}
          </span>
        )}
      </div>
    </>
  );
}
