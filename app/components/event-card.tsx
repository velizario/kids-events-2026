import type { Ref } from "react";
import { Link } from "react-router";

import type { EventCard } from "../domain/event-card";
import { FROM_LIST, opensHere } from "../lib/opened-from-list";
import { formatAges, formatPrice, formatUnchecked, texts } from "../texts/bg";
import { EventPicture } from "./event-picture";
import { EventTimes } from "./event-times";

export function EventCardView({
  card,
  linkRef,
  onOpen,
}: {
  card: EventCard;
  linkRef?: Ref<HTMLAnchorElement>;
  onOpen?: () => void;
}) {
  return (
    <article className="relative overflow-hidden rounded-2xl border border-line bg-white outline-action has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-offset-2">
      <EventPicture
        category={card.category}
        eventId={card.eventId}
        size="h-28"
      />
      <div className="px-4 py-3 wrap-anywhere">
        <h3 className="text-lg font-bold">
          {/* It lies over the whole card, which also shows its focus. */}
          <Link
            to={`/events/${card.eventId}`}
            state={FROM_LIST}
            ref={linkRef}
            onClick={(click) => {
              if (opensHere(click)) onOpen?.();
            }}
            className="outline-hidden after:absolute after:inset-0"
          >
            {card.title}
          </Link>
        </h3>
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
        {card.uncheckedSince && (
          <p className="mt-1 font-bold">{formatUnchecked(card.uncheckedSince)}</p>
        )}
      </div>
    </article>
  );
}
