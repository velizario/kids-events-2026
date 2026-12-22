import { describe, expect, test } from "vitest";

import type { EventCard } from "../app/domain/event-card";
import { groupByDay } from "../app/domain/event-list";

function card(eventId: string, day: string): EventCard {
  return {
    eventId,
    day,
    title: `Събитие ${eventId}`,
    category: "other",
    area: null,
    ageMin: null,
    ageMax: null,
    priceMin: null,
    priceMax: null,
    performances: [{ startsAt: `${day}T09:00:00Z`, endsAt: null }],
  };
}

describe("grouping cards by day", () => {
  test("puts the cards of a day together, in the order received", () => {
    const late = card("b", "2026-12-24");
    const early = card("a", "2026-12-24");
    const friday = card("b", "2026-12-25");

    expect(groupByDay([late, early, friday])).toEqual([
      { day: "2026-12-24", cards: [late, early] },
      { day: "2026-12-25", cards: [friday] },
    ]);
  });

  test("gives no days for no cards", () => {
    expect(groupByDay([])).toEqual([]);
  });
});
