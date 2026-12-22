import { Fragment } from "react";

import type {
  EventCard,
  EventCategory,
  EventPerformance,
} from "../domain/event-card";
import { formatAges, formatPrice, formatTime, texts } from "../texts/bg";

const pictures: Record<EventCategory, { emoji: string; colour: string }> = {
  theatre: { emoji: "🎭", colour: "bg-tile-sun" },
  workshop: { emoji: "🎨", colour: "bg-tile-peach" },
  concert: { emoji: "🎻", colour: "bg-tile-sun" },
  museum: { emoji: "🔭", colour: "bg-tile-blue" },
  festival: { emoji: "🎪", colour: "bg-tile-peach" },
  sport: { emoji: "⚽", colour: "bg-tile-blue" },
  other: { emoji: "⭐", colour: "bg-tile-mint" },
};

function Time({ moment }: { moment: string }) {
  return <time dateTime={moment}>{formatTime(moment)}</time>;
}

function Times({ performances }: { performances: EventPerformance[] }) {
  return performances.map(({ startsAt, endsAt }, index) => (
    <Fragment key={startsAt}>
      {index > 0 && ", "}
      <span className="whitespace-nowrap">
        <Time moment={startsAt} />
        {endsAt !== null && (
          <>
            –<Time moment={endsAt} />
          </>
        )}
      </span>
    </Fragment>
  ));
}

export function EventCardView({ card }: { card: EventCard }) {
  const picture = pictures[card.category];

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white">
      <div
        aria-hidden="true"
        className={`flex h-28 items-center justify-center text-6xl ${picture.colour}`}
      >
        {picture.emoji}
      </div>
      <div className="px-4 py-3 wrap-anywhere">
        <h3 className="text-lg font-bold">{card.title}</h3>
        <p className="mt-1 text-muted">
          <Times performances={card.performances} />
          {" · "}
          <span className="whitespace-nowrap">
            {formatAges(card.ageMin, card.ageMax)}
          </span>
          {" · "}
          <span>{card.area ?? texts.areaNotStated}</span>
          {" · "}
          <span className="whitespace-nowrap">
            {formatPrice(card.priceMin, card.priceMax)}
          </span>
        </p>
      </div>
    </article>
  );
}
