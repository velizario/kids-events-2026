import { useRef } from "react";
import { data } from "react-router";

import { EventCardView } from "../components/event-card";
import { EventListEnd } from "../components/event-list-end";
import { groupByDay } from "../domain/event-list";
import { parsePageNumber } from "../domain/page-number";
import { loadEventPage } from "../lib/event-page.server";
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

export async function loader({ request }: Route.LoaderArgs) {
  const page = parsePageNumber(
    new URL(request.url).searchParams.get("page") ?? "1",
  );
  if (page === null) throw data(null, { status: 404 });

  const asOf = new Date();
  const loaded = await loadEventPage(request, page, asOf);
  if (loaded === null) throw data(null, { status: 503 });

  return { ...loaded, page, asOf: asOf.toISOString() };
}

function isWeekend(day: string): boolean {
  return new Date(day).getUTCDay() % 6 === 0;
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { page, asOf } = loaderData;
  const { list, addedCount, endRef, tryAgain } = useEventList(loaderData);
  const lastCardRef = useRef<HTMLLIElement>(null);
  const { cards, status } = list;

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
                <EventCardView card={card} />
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
          page={page}
          onTryAgain={handleTryAgain}
        />
      </div>
      {page > 1 && (
        <a href="/" className="mt-4 inline-block py-2 underline">
          {texts.backToListStart}
        </a>
      )}
    </main>
  );
}
