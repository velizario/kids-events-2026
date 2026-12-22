import type { EventCard } from "../domain/event-card";
import { formatAges, formatPrice, texts } from "../texts/bg";
import { EventPicture } from "./event-picture";
import { EventTimes } from "./event-times";

export function EventCardView({ card }: { card: EventCard }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white">
      <EventPicture category={card.category} size="h-28 text-6xl" />
      <div className="px-4 py-3 wrap-anywhere">
        <h3 className="text-lg font-bold">{card.title}</h3>
        <p className="mt-1 text-muted">
          <EventTimes performances={card.performances} />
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
