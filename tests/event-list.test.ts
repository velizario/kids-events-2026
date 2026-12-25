import { describe, expect, test } from "vitest";

import type { EventCard } from "../app/domain/event-card";
import {
  eventListReducer,
  groupByDay,
  startEventList,
  type EventList,
  type EventListAction,
} from "../app/domain/event-list";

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
});

const first = card("a", "2026-12-24");
const second = card("b", "2026-12-24");
const third = card("c", "2026-12-25");

/** The list as the home page gives it, before anything more is loaded. */
function opened(page = 1, hasMore = true): EventList {
  return startEventList({ cards: [first], hasMore, page });
}

function after(list: EventList, ...actions: EventListAction[]): EventList {
  return actions.reduce(eventListReducer, list);
}

const started: EventListAction = { type: "loadStarted" };

function arrived(
  page: number,
  cards: EventCard[],
  hasMore = true,
): EventListAction {
  return { type: "pageArrived", page, cards, hasMore };
}

function failed(page: number): EventListAction {
  return { type: "loadFailed", page };
}

describe("loading more cards", () => {
  test("adds the new cards and moves to the page after", () => {
    expect(after(opened(), started, arrived(2, [second, third]))).toEqual({
      status: "ready",
      cards: [first, second, third],
      nextPage: 3,
    });
  });

  test("puts a day split between two loads under one heading", () => {
    const list = after(opened(), started, arrived(2, [second, third]));

    expect(groupByDay(list.cards)).toEqual([
      { day: "2026-12-24", cards: [first, second] },
      { day: "2026-12-25", cards: [third] },
    ]);
  });

  test("shows no card twice when a new event pushed one to the next page", () => {
    const pushedDown = { ...first, title: "Ново заглавие" };
    const list = after(
      opened(),
      started,
      arrived(2, [second]),
      started,
      arrived(3, [pushedDown, third, second]),
    );

    expect(list.cards).toEqual([first, second, third]);
  });

  test("is finished when the server says there are no more", () => {
    expect(after(opened(), started, arrived(2, [second], false))).toEqual({
      status: "finished",
      cards: [first, second],
      nextPage: null,
    });
  });
});

describe("a load that fails", () => {
  test("keeps the cards and the page to ask for", () => {
    expect(after(opened(), started, failed(2))).toEqual({
      status: "failed",
      cards: [first],
      nextPage: 2,
    });
  });

  test("can be tried again for the same page", () => {
    const retrying = after(opened(), started, failed(2), started);

    expect(retrying).toEqual({
      status: "loading",
      cards: [first],
      nextPage: 2,
    });
    expect(after(retrying, arrived(2, [second]))).toEqual({
      status: "ready",
      cards: [first, second],
      nextPage: 3,
    });
  });
});
