import { texts } from "../texts/bg";

/**
 * Says at the top of the screen that the next page is loading. It lies over
 * the page, so nothing moves. At the start of the page it is below the trial
 * notice, so it doesn't hide it. Its live region is always there, because
 * screen readers only follow one that they already know.
 */
export function LoadingBar({ loading }: { loading: boolean }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none sticky top-0 z-10 h-0"
    >
      {loading && (
        <p className="animate-appear-late bg-ink py-2 text-center font-bold text-white">
          {texts.loadingPage}
        </p>
      )}
    </div>
  );
}
