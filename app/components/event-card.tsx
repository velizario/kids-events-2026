import type { Ref } from "react";
import { Link } from "react-router";

import type { EventCard } from "../domain/event-card";
import type { CardColour } from "../domain/list-colours";
import { FROM_LIST, opensHere } from "../lib/opened-from-list";
import { formatAges, formatPrice, formatUnchecked, texts } from "../texts/bg";
import { EventPicture } from "./event-picture";
import { EventTimes } from "./event-times";
import { FactIcon } from "./fact-icon";

const backgrounds: Record<CardColour, string> = {
  rose: "bg-card-rose",
  yellow: "bg-card-yellow",
  lilac: "bg-card-lilac",
  blue: "bg-card-blue",
  peach: "bg-card-peach",
  green: "bg-card-green",
};

/** The corners of a card, also for what its list puts around it. */
export const CARD_CORNERS = "rounded-[1.375rem] rounded-br-[4.75rem]";

/**
 * Higher where one card fills a middle-sized screen: the drawing fills the
 * width, so it would lose its top and bottom.
 */
const PICTURE =
  "h-43 rounded-[0.8125rem] rounded-br-[3.875rem] min-[30rem]:h-65 min-[47.5rem]:h-43";

export function EventCardView({
  card,
  colour,
  linkRef,
  onOpen,
}: {
  card: EventCard;
  colour: CardColour;
  linkRef?: Ref<HTMLAnchorElement>;
  onOpen?: () => void;
}) {
  const hasPrice = card.priceMin !== null || card.priceMax !== null;
  return (
    <article
      className={`relative h-full p-3.25 pb-6 outline-action has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-offset-2 ${backgrounds[colour]} ${CARD_CORNERS}`}
    >
      <EventPicture
        category={card.category}
        eventId={card.eventId}
        size={PICTURE}
      />
      <div className="px-1.75 pt-4 wrap-anywhere">
        <h3 className="text-[1.875rem]/8">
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
        {/* Not up to the edge, because of the large corner. */}
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-0.5 pr-6 text-[1.0625rem]/6 font-medium">
          <span className="-mr-6 mb-1 w-[calc(100%+1.5rem)] font-heading text-[1.625rem]/7 font-black">
            <EventTimes performances={card.performances} />
            <Separator />
          </span>
          <span className="flex items-center gap-1.25">
            <FactIcon of="person" />
            <span>
              {formatAges(card.ageMin, card.ageMax)}
              <Separator />
            </span>
          </span>
          <span className="flex items-center gap-1.25">
            <FactIcon of="place" />
            <span>
              {card.area ?? texts.areaNotStated}
              <Separator />
            </span>
          </span>
          <span
            className={
              hasPrice ? "font-heading text-[1.5625rem]/7 font-black" : ""
            }
          >
            {formatPrice(card.priceMin, card.priceMax)}
          </span>
        </p>
        {card.uncheckedSince && (
          <p className="mt-3 mr-6 text-[1.0625rem]/6 font-bold text-balance">
            {formatUnchecked(card.uncheckedSince)}
          </p>
        )}
      </div>
    </article>
  );
}

/** Keeps the facts apart where they are read out or copied, not on the screen. */
function Separator() {
  return <span className="text-[0px]/0"> · </span>;
}
