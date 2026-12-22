import type { EventCard } from "./event-card";

export type EventDay = {
  /** The date in Sofia, as YYYY-MM-DD. */
  day: string;
  cards: EventCard[];
};

/** Days and their cards stay in the order in which the cards were received. */
export function groupByDay(cards: EventCard[]): EventDay[] {
  const days = new Map<string, EventCard[]>();
  for (const card of cards) {
    const sameDay = days.get(card.day);
    if (sameDay) sameDay.push(card);
    else days.set(card.day, [card]);
  }
  return Array.from(days, ([day, cards]) => ({ day, cards }));
}
