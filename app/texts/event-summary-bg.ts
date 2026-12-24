import { type EventDetails, sofiaDay } from "../domain/event-details";
import { formatAges, formatDay, formatPrice, formatTime, texts } from "./bg";

/**
 * An event's facts in one line, for shared links and search engines. What isn't
 * stated is left out; without anything it is about the site.
 */
export function formatEventSummary(
  {
    performances: [first, ...others],
    venue,
    ageMin,
    ageMax,
    priceMin,
    priceMax,
  }: Pick<
    EventDetails,
    "performances" | "venue" | "ageMin" | "ageMax" | "priceMin" | "priceMax"
  >,
  now: string,
): string {
  const start =
    first &&
    `${formatDay(sofiaDay(first.startsAt), now)}, ${formatTime(first.startsAt)}`;
  const facts = [
    start && (others.length > 0 ? `${start} и други дати` : start),
    venue,
    (ageMin !== null || ageMax !== null) && formatAges(ageMin, ageMax),
    priceMin !== null && formatPrice(priceMin, priceMax),
  ].filter(Boolean);
  return facts.length > 0 ? facts.join(" · ") : texts.siteDescription;
}
