import { useEffect, useRef, useState } from "react";
import { data, useLocation } from "react-router";

import { CalendarPage } from "../components/calendar-page";
import { CARD_CORNERS, EventCardView } from "../components/event-card";
import { EventFilterPanel } from "../components/event-filters";
import { EventListEnd } from "../components/event-list-end";
import { HomeFoot } from "../components/home-foot";
import { HomeOpening } from "../components/home-opening";
import { ListRefresh } from "../components/list-refresh";
import { SIDES } from "../components/page-sides";
import {
  type EventFilters,
  filterQuery,
  listHref,
  NO_FILTERS,
  parseFilters,
} from "../domain/event-filters";
import {
  type EventDay,
  groupByDay,
  isOutdated,
  loadedSoFar,
} from "../domain/event-list";
import {
  cardColour,
  type DayColour,
  dayColour,
} from "../domain/list-colours";
import { isWholeList } from "../domain/listing";
import { parsePageNumber } from "../domain/page-number";
import { loadEventPage } from "../lib/event-page.server";
import { PageAddress } from "../lib/page-address";
import {
  listAddress,
  type OpenedCard,
  readSavedList,
  readShownList,
  rememberShownList,
  type SavedList,
  saveList,
} from "../lib/saved-list";
import { useEventList } from "../lib/use-event-list";
import { useHasAccounts } from "../lib/use-has-accounts";
import { useFilterChanges } from "../lib/use-filter-changes";
import { useListRefresh } from "../lib/use-list-refresh";
import { texts } from "../texts/bg";
import type { Route } from "./+types/home";

export { ErrorPageWithHeader as ErrorBoundary } from "./error-page";

export function meta({ loaderData }: Route.MetaArgs) {
  // Without a list the error page has its own title.
  if (!loaderData) return [];

  return [
    { title: texts.siteName },
    { name: "description", content: texts.siteDescription },
  ];
}

export async function loader({
  request,
}: Route.LoaderArgs): Promise<SavedList> {
  const query = new URL(request.url).searchParams;
  const page = parsePageNumber(query.get("page") ?? "1");
  const filters = parseFilters(query);
  if (page === null || filters === null) throw data(null, { status: 404 });

  const asOf = new Date();
  const loaded = await loadEventPage(request, page, asOf, filters);
  if (loaded === null) throw data(null, { status: 503 });

  return {
    ...loaded,
    page,
    firstPage: page,
    asOf: asOf.toISOString(),
    openedCard: null,
  };
}

const dayBackgrounds: Record<DayColour, string> = {
  sky: "bg-day-sky",
  cream: "bg-day-cream",
  pink: "bg-day-pink",
};

/**
 * Below the large corner of the day before, this day's colour shows. It lies
 * under all days, also under that one.
 */
const UNDER_LAST_CORNER =
  "before:absolute before:inset-x-0 before:bottom-full before:-z-10 before:h-20 before:bg-inherit";

const ANSWER_TIMEOUT_MS = 10_000;

type ReturnedList = SavedList & {
  /**
   * Set on every list that the browser gets from the server without opening the
   * page again, also when there was no earlier one.
   */
  startAtTop?: true;
  /** Set on an old list that couldn't be refreshed: when that was. */
  refreshFailedAt?: number;
};

/**
 * Runs when the list is reached from a page of this site, as on going back, and
 * when the one on the screen is refreshed.
 */
export async function clientLoader({
  request,
  serverLoader,
}: Route.ClientLoaderArgs): Promise<ReturnedList> {
  const address = listAddress(new URL(request.url));
  const shown = readShownList(address);
  const old = shown ?? readSavedList(address);
  if (!shown && old && !isOutdated(old.asOf, new Date())) return old;

  try {
    return { ...(await answerInTime(serverLoader())), startAtTop: true };
  } catch (error) {
    if (!old) throw error;
    return { ...old, refreshFailedAt: Date.now() };
  }
}

async function answerInTime<T>(answer: Promise<T>): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<never>((_resolve, reject) => {
    timeout = setTimeout(
      () => reject(new Error("no answer in time")),
      ANSWER_TIMEOUT_MS,
    );
  });
  try {
    return await Promise.race([answer, tooLate]);
  } finally {
    clearTimeout(timeout);
  }
}

function isSameCard(card: OpenedCard, other: OpenedCard | null): boolean {
  return card.eventId === other?.eventId && card.day === other.day;
}

function useFilters(): EventFilters {
  const { search } = useLocation();
  // The server refuses an address with other filters than it knows.
  return parseFilters(new URLSearchParams(search)) ?? NO_FILTERS;
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { asOf, startAtTop, refreshFailedAt }: ReturnedList = loaderData;
  const filters = useFilters();
  const hasAccounts = useHasAccounts();
  const { search } = useLocation();
  const { applyFilters, clearFilters, followShortcut } = useFilterChanges();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const failed = refreshFailedAt !== undefined;
  const [firstCard] = loaderData.cards;
  const startsWithDay = firstCard !== undefined && !firstCard.unsure;
  const { refreshing, refresh } = useListRefresh(asOf, startAtTop === true || failed);

  useEffect(() => {
    if (!startAtTop) return;
    // `ScrollRestoration` has gone to the old place, which a new list lacks.
    scrollTo(0, 0);
    // What had the focus went away with the old list or its notice.
    if (document.activeElement === document.body) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [startAtTop, asOf]);

  return (
    <div className="flex min-h-svh flex-col">
      {isWholeList(new URLSearchParams(search)) && <PageAddress path="/" />}
      <HomeOpening hasAccounts={hasAccounts} />
      <main className="grow pb-6">
        {/* The filters stand on the first day's colour, if a day follows them. */}
        <div
          className={`pt-4.5 min-[47.5rem]:pt-6 ${startsWithDay ? dayBackgrounds[dayColour(0)] : "pb-8"} ${SIDES}`}
        >
          {/* Only heard: it gets the focus with each new list. */}
          <h2 ref={headingRef} tabIndex={-1} className="sr-only outline-hidden">
            {texts.upcomingEvents}
          </h2>
          {/* Made anew when the filters change: closed, with the current choice. */}
          <EventFilterPanel
            key={filterQuery(filters)}
            filters={filters}
            onApply={applyFilters}
            onClear={clearFilters}
            onShortcut={followShortcut}
          />
        </div>
        {/* A new list starts afresh, without what the old one was doing. */}
        <UpcomingEvents
          key={asOf}
          loaded={loaderData}
          filters={filters}
          hasNotice={failed}
        />
        <ListRefresh
          result={failed ? "failed" : startAtTop ? "refreshed" : null}
          attempt={refreshFailedAt ?? asOf}
          refreshing={refreshing}
          onTryAgain={refresh}
        />
      </main>
      <HomeFoot hasAccounts={hasAccounts} />
    </div>
  );
}

/** The cards by day, those that may not match last, and what comes after them. */
function UpcomingEvents({
  loaded,
  filters,
  hasNotice,
}: {
  loaded: SavedList;
  filters: EventFilters;
  /** Whether the notice of `ListRefresh` lies over the page. */
  hasNotice: boolean;
}) {
  const { firstPage, asOf, openedCard: returnedFrom } = loaded;
  const { list, addedCount, endRef, tryAgain } = useEventList(loaded, filters);
  const lastCardRef = useRef<HTMLLIElement>(null);
  const { cards, status } = list;
  const returnedFromRef = useRef<HTMLAnchorElement>(null);
  const [openedCard, setOpenedCard] = useState<OpenedCard | null>(returnedFrom);
  const address = listAddress(useLocation());
  const matchDays = groupByDay(cards.filter((card) => !card.unsure));
  const unsureDays = groupByDay(cards.filter((card) => card.unsure));

  useEffect(() => {
    const shown = { ...loadedSoFar(list), firstPage, asOf, openedCard };
    saveList(address, shown);
    return rememberShownList(address, shown);
  }, [address, list, firstPage, asOf, openedCard]);

  useEffect(() => {
    // The place itself is restored by `ScrollRestoration`.
    returnedFromRef.current?.focus({ preventScroll: true });
  }, []);

  function handleTryAgain() {
    // The button is about to disappear. From the last card, a screen reader
    // reads on into the new ones.
    lastCardRef.current?.focus({ preventScroll: true });
    tryAgain();
  }

  /**
   * Each part of the list needs a name of its own: both can have a day. The
   * colours go on from `daysBefore`, the number of days in the part before.
   */
  const renderDays = (part: string, partDays: EventDay[], daysBefore = 0) =>
    partDays.map(({ day, cards: dayCards }, index) => {
      const headingId = `${part}-${day}`;
      const place = daysBefore + index;
      return (
        <section
          key={day}
          aria-labelledby={headingId}
          className={`relative rounded-br-[5rem] pt-7.5 pb-22.5 min-[56.25rem]:grid min-[56.25rem]:grid-cols-[auto_minmax(0,1fr)] min-[56.25rem]:items-start min-[56.25rem]:gap-x-7 ${SIDES} ${dayBackgrounds[dayColour(place)]} ${index > 0 ? UNDER_LAST_CORNER : ""}`}
        >
          {/* It stops below the loading bar, which lies over the page. */}
          <CalendarPage
            id={headingId}
            className="relative min-[56.25rem]:sticky min-[56.25rem]:top-14"
            day={day}
            asOf={asOf}
          />
          {/* Safari doesn't announce a list without bullets unless it has the role. */}
          <ul
            role="list"
            className="mt-6 grid grid-cols-1 gap-4.5 min-[47.5rem]:grid-cols-2 min-[47.5rem]:gap-6.5 min-[56.25rem]:mt-0 min-[56.25rem]:gap-5 min-[68rem]:grid-cols-3"
          >
            {dayCards.map((card, cardPlace) => (
              <li
                key={card.eventId}
                ref={card === cards.at(-1) ? lastCardRef : undefined}
                tabIndex={-1}
                className={CARD_CORNERS}
              >
                <EventCardView
                  card={card}
                  colour={cardColour(place, cardPlace)}
                  linkRef={
                    isSameCard(card, returnedFrom) ? returnedFromRef : undefined
                  }
                  onOpen={() =>
                    setOpenedCard({ eventId: card.eventId, day: card.day })
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      );
    });

  return (
    // What gets the focus must not end up behind the notice.
    <div
      className={`isolate ${hasNotice ? "[&_a]:scroll-mb-40 [&_button]:scroll-mb-40" : ""}`}
    >
      {renderDays("day", matchDays)}
      {unsureDays.length > 0 && (
        <>
          <div className={`pb-8 ${matchDays.length > 0 ? "pt-10" : ""} ${SIDES}`}>
            {firstPage === 1 && matchDays.length === 0 && (
              <p className="mb-6">{texts.noCertainMatch}</p>
            )}
            <h2 className="text-xl font-bold">{texts.unsureEvents}</h2>
            <p className="mt-1 max-w-xl text-muted">{texts.unsureReason}</p>
          </div>
          {renderDays("unsure", unsureDays, matchDays.length)}
        </>
      )}

      <div ref={endRef} className={SIDES}>
        <EventListEnd
          status={status}
          cardCount={cards.length}
          addedCount={addedCount}
          page={firstPage}
          filters={filters}
          onTryAgain={handleTryAgain}
        />
      </div>
      {firstPage > 1 && (
        <div className={SIDES}>
          <a
            href={listHref(filters)}
            className="mt-4 inline-block py-2 underline"
          >
            {texts.backToListStart}
          </a>
        </div>
      )}
    </div>
  );
}
