import { useEffect, useRef, useState } from "react";
import { data, useLocation } from "react-router";

import { EventCardView } from "../components/event-card";
import { EventFilterPanel } from "../components/event-filters";
import { EventListEnd } from "../components/event-list-end";
import { ListRefresh } from "../components/list-refresh";
import type { EventCard } from "../domain/event-card";
import {
  type EventFilters,
  filterQuery,
  listHref,
  NO_FILTERS,
  parseFilters,
} from "../domain/event-filters";
import { groupByDay, isOutdated, loadedSoFar } from "../domain/event-list";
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
import { accountTexts } from "../texts/accounts-bg";
import { formatDay, texts } from "../texts/bg";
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

function isWeekend(day: string): boolean {
  return new Date(day).getUTCDay() % 6 === 0;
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
  const { applyFilters, clearFilters } = useFilterChanges();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const failed = refreshFailedAt !== undefined;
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
    <main className="mx-auto max-w-xl p-6">
      {isWholeList(new URLSearchParams(search)) && <PageAddress path="/" />}
      <h1 className="text-3xl font-bold">{texts.siteName}</h1>
      <a href="/submit-event" className="mt-1 inline-block py-2 underline">
        {texts.submitTitle}
      </a>
      {hasAccounts && (
        <a href="/my-events" className="block w-fit py-2 underline">
          {accountTexts.forOrganisers}
        </a>
      )}
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="mt-2 text-xl font-bold outline-hidden"
      >
        {texts.upcomingEvents}
      </h2>
      {/* Made anew when the filters change: closed, with the current choice. */}
      <EventFilterPanel
        key={filterQuery(filters)}
        filters={filters}
        onApply={applyFilters}
        onClear={clearFilters}
      />
      {/* A new list starts afresh, without what the old one was doing. */}
      <UpcomingEvents key={asOf} loaded={loaderData} filters={filters} />
      <ListRefresh
        result={failed ? "failed" : startAtTop ? "refreshed" : null}
        attempt={refreshFailedAt ?? asOf}
        refreshing={refreshing}
        onTryAgain={refresh}
      />
      <p className="mt-8 flex flex-wrap gap-x-4 text-muted">
        <a href="/terms" className="py-2 underline">
          {texts.toTerms}
        </a>
        <a href="/privacy" className="py-2 underline">
          {texts.toPrivacy}
        </a>
      </p>
    </main>
  );
}

/** The cards by day, those that may not match last, and what comes after them. */
function UpcomingEvents({
  loaded,
  filters,
}: {
  loaded: SavedList;
  filters: EventFilters;
}) {
  const { firstPage, asOf, openedCard: returnedFrom } = loaded;
  const { list, addedCount, endRef, tryAgain } = useEventList(loaded, filters);
  const lastCardRef = useRef<HTMLLIElement>(null);
  const { cards, status } = list;
  const returnedFromRef = useRef<HTMLAnchorElement>(null);
  const [openedCard, setOpenedCard] = useState<OpenedCard | null>(returnedFrom);
  const address = listAddress(useLocation());
  const matches = cards.filter((card) => !card.unsure);
  const unsureCards = cards.filter((card) => card.unsure);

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

  /** Each part of the list needs a name of its own: both can have a day. */
  const renderDays = (part: string, partCards: EventCard[]) =>
    groupByDay(partCards).map(({ day, cards: dayCards }) => {
      const headingId = `${part}-${day}`;
      return (
        <section key={day} aria-labelledby={headingId} className="mt-6">
          <h2
            id={headingId}
            className={`text-lg font-bold ${isWeekend(day) ? "rounded-xl bg-tile-sun px-4 py-1" : "py-1"}`}
          >
            {formatDay(day, asOf)}
          </h2>
          {/* Safari doesn't announce a list without bullets unless it has the role. */}
          <ul role="list" className="mt-3 space-y-4">
            {dayCards.map((card) => (
              <li
                key={card.eventId}
                ref={card === cards.at(-1) ? lastCardRef : undefined}
                tabIndex={-1}
              >
                <EventCardView
                  card={card}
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
    <div className="[&_a]:scroll-mb-40 [&_button]:scroll-mb-40">
      {renderDays("day", matches)}
      {unsureCards.length > 0 && (
        <>
          {firstPage === 1 && matches.length === 0 && (
            <p className="mt-6">{texts.noCertainMatch}</p>
          )}
          <h2 className="mt-8 text-xl font-bold">{texts.unsureEvents}</h2>
          <p className="mt-1 text-muted">{texts.unsureReason}</p>
          {renderDays("unsure", unsureCards)}
        </>
      )}

      <div ref={endRef}>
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
        <a
          href={listHref(filters)}
          className="mt-4 inline-block py-2 underline"
        >
          {texts.backToListStart}
        </a>
      )}
    </div>
  );
}
