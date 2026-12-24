import { type EventFilters, filterQuery, listHref } from "../domain/event-filters";
import type { EventList } from "../domain/event-list";
import { useScriptsRun } from "../lib/use-scripts-run";
import { formatAdded, texts } from "../texts/bg";

type Status = EventList["status"];

const buttonStyle =
  "rounded-2xl border border-ink bg-white px-4 py-3 text-center font-bold";

/** What stands below the cards, and what screen readers hear about loading. */
export function EventListEnd({
  status,
  cardCount,
  addedCount,
  page,
  filters,
  onTryAgain,
}: {
  status: Status;
  cardCount: number;
  /** How many cards the last load added, or null before the first load. */
  addedCount: number | null;
  /** The number of the page that was opened. */
  page: number;
  filters: EventFilters;
  onTryAgain: () => void;
}) {
  const scriptsRun = useScriptsRun();
  const hasNextPage = status === "ready" || status === "loading";

  return (
    <div className="mt-6 max-w-xl">
      {hasNextPage && !scriptsRun && (
        <a href={listHref(filters, page + 1)} className={`block ${buttonStyle}`}>
          {texts.moreEvents}
        </a>
      )}
      {hasNextPage && scriptsRun && (
        // Hidden because it is also there before loading starts. Screen readers
        // hear about the loading itself from the live region below.
        <p aria-hidden="true" className="py-3 text-center text-muted">
          {texts.loadingMore}
        </p>
      )}
      {status === "failed" && (
        <>
          <p>{texts.loadingMoreFailed}</p>
          <button
            type="button"
            onClick={onTryAgain}
            className={`mt-3 w-full ${buttonStyle}`}
          >
            {texts.tryAgain}
          </button>
        </>
      )}
      {status === "finished" && <p>{endMessage(cardCount, page, filters)}</p>}
      <p role="status" className="sr-only">
        {addedCount !== null && announcement(status, addedCount)}
      </p>
    </div>
  );
}

function announcement(status: Status, addedCount: number): string {
  if (status === "loading") return texts.loadingMore;
  if (status === "failed") return texts.loadingMoreFailed;
  return [
    addedCount > 0 && formatAdded(addedCount),
    status === "finished" && texts.allEventsShown,
  ]
    .filter(Boolean)
    .join(" ");
}

function endMessage(
  cardCount: number,
  page: number,
  filters: EventFilters,
): string {
  if (cardCount > 0) return texts.allEventsShown;
  if (page > 1) return texts.noMoreEvents;
  return filterQuery(filters) ? texts.noEventsFound : texts.noUpcomingEvents;
}
