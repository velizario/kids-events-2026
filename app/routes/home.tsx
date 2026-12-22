import { useEffect, useRef, useState } from "react";
import { data, useLocation } from "react-router";

import { EventCardView } from "../components/event-card";
import { EventListEnd } from "../components/event-list-end";
import { groupByDay, isOutdated, loadedSoFar } from "../domain/event-list";
import { parsePageNumber } from "../domain/page-number";
import { loadEventPage } from "../lib/event-page.server";
import {
  listAddress,
  type OpenedCard,
  readSavedList,
  type SavedList,
  saveList,
} from "../lib/saved-list";
import { useEventList } from "../lib/use-event-list";
import { formatDay, texts } from "../texts/bg";
import type { Route } from "./+types/home";

export { ErrorPage as ErrorBoundary } from "./error-page";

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
  const page = parsePageNumber(
    new URL(request.url).searchParams.get("page") ?? "1",
  );
  if (page === null) throw data(null, { status: 404 });

  const asOf = new Date();
  const loaded = await loadEventPage(request, page, asOf);
  if (loaded === null) throw data(null, { status: 503 });

  return {
    ...loaded,
    page,
    firstPage: page,
    asOf: asOf.toISOString(),
    openedCard: null,
  };
}

/** Runs only when the list is reached from a page of this site, as on going back. */
export async function clientLoader({
  request,
  serverLoader,
}: Route.ClientLoaderArgs): Promise<SavedList & { startAtTop?: boolean }> {
  const saved = readSavedList(listAddress(new URL(request.url)));
  if (saved && !isOutdated(saved.asOf, new Date())) return saved;
  return { ...(await serverLoader()), startAtTop: true };
}

function isWeekend(day: string): boolean {
  return new Date(day).getUTCDay() % 6 === 0;
}

function isSameCard(card: OpenedCard, other: OpenedCard | null): boolean {
  return card.eventId === other?.eventId && card.day === other.day;
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { firstPage, asOf, openedCard: returnedFrom } = loaderData;
  const { list, addedCount, endRef, tryAgain } = useEventList(loaderData);
  const lastCardRef = useRef<HTMLLIElement>(null);
  const { cards, status } = list;
  const returnedFromRef = useRef<HTMLAnchorElement>(null);
  const [openedCard, setOpenedCard] = useState<OpenedCard | null>(returnedFrom);
  const startAtTop = "startAtTop" in loaderData && loaderData.startAtTop;
  const address = listAddress(useLocation());

  useEffect(() => {
    saveList(address, { ...loadedSoFar(list), firstPage, asOf, openedCard });
  }, [address, list, firstPage, asOf, openedCard]);

  useEffect(() => {
    // The place itself is restored by `ScrollRestoration`.
    returnedFromRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    // `ScrollRestoration` has gone to the old place, which a new list lacks.
    if (startAtTop) scrollTo(0, 0);
  }, [startAtTop]);

  function handleTryAgain() {
    // The button is about to disappear. From the last card, a screen reader
    // reads on into the new ones.
    lastCardRef.current?.focus({ preventScroll: true });
    tryAgain();
  }

  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-3xl font-bold">{texts.siteName}</h1>
      <h2 className="mt-4 text-xl font-bold">{texts.upcomingEvents}</h2>

      {groupByDay(cards).map(({ day, cards: dayCards }) => (
        <section key={day} aria-labelledby={`day-${day}`} className="mt-6">
          <h2
            id={`day-${day}`}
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
      ))}

      <div ref={endRef}>
        <EventListEnd
          status={status}
          cardCount={cards.length}
          addedCount={addedCount}
          page={firstPage}
          onTryAgain={handleTryAgain}
        />
      </div>
      {firstPage > 1 && (
        <a href="/" className="mt-4 inline-block py-2 underline">
          {texts.backToListStart}
        </a>
      )}
    </main>
  );
}
