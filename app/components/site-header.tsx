import { texts } from "../texts/bg";
import { EVENT_SIDES, EVENT_WIDTH } from "./page-sides";

/**
 * The site's name, which leads home. A plain link that opens the page anew:
 * then the list is at its start and not where the visitor left it.
 */
export function SiteHeader({
  inNewTab = false,
  isAboveEvent = false,
}: {
  inNewTab?: boolean;
  /** In line with an event's own page, which uses the width of the screen. */
  isAboveEvent?: boolean;
}) {
  return (
    <header className="bg-sky">
      <div
        className={
          isAboveEvent ? `${EVENT_WIDTH} ${EVENT_SIDES}` : "mx-auto max-w-xl px-6"
        }
      >
        <a
          href="/"
          target={inNewTab ? "_blank" : undefined}
          // Its outline is inside, because the link reaches the edge of the screen.
          className="-mx-2 inline-block px-2 py-2 font-heading text-[1.75rem]/7 font-black text-action -outline-offset-3"
        >
          {texts.siteName}
          {inNewTab && <span className="sr-only"> ({texts.opensNewTab})</span>}
        </a>
      </div>
    </header>
  );
}
