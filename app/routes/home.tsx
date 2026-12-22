import { data } from "react-router";

import { EventCardView } from "../components/event-card";
import { groupByDay } from "../domain/event-list";
import { MAX_PAGE, parsePageNumber } from "../domain/page-number";
import { loadEventPage } from "../lib/event-page.server";
import { formatDay, texts } from "../texts/bg";
import type { Route } from "./+types/home";

export function meta() {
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
  const { cards, hasMore, page, asOf } = loaderData;

  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-3xl font-bold">{texts.siteName}</h1>
      <h2 className="mt-4 text-xl font-bold">{texts.upcomingEvents}</h2>

      {groupByDay(cards).map(({ day, cards }) => (
        <section key={day} aria-labelledby={`day-${day}`} className="mt-6">
          <h2
            id={`day-${day}`}
            className={`text-lg font-bold ${isWeekend(day) ? "rounded-xl bg-tile-sun px-4 py-1" : "py-1"}`}
          >
            {formatDay(day, asOf)}
          </h2>
          {/* Safari doesn't announce a list without bullets unless it has the role. */}
          <ul role="list" className="mt-3 space-y-4">
            {cards.map((card) => (
              <li key={card.eventId}>
                <EventCardView card={card} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {hasMore && page < MAX_PAGE && (
        <a
          href={`/?page=${page + 1}`}
          className="mt-6 block rounded-2xl border border-ink bg-white px-4 py-3 text-center font-bold"
        >
          {texts.moreEvents}
        </a>
      )}
      {!hasMore && <p className="mt-6">{endMessage(cards.length, page)}</p>}
      {page > 1 && (
        <a href="/" className="mt-4 inline-block py-2 underline">
          {texts.backToListStart}
        </a>
      )}
    </main>
  );
}

function endMessage(cardCount: number, page: number): string {
  if (cardCount > 0) return texts.allEventsShown;
  return page === 1 ? texts.noUpcomingEvents : texts.noMoreEvents;
}
