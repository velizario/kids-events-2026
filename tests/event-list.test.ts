import { describe, expect, test } from "vitest";

import type { EventCard } from "../app/domain/event-card";
import {
  eventListReducer,
  groupByDay,
  isOutdated,
  loadedSoFar,
  startEventList,
  type EventList,
  type EventListAction,
} from "../app/domain/event-list";
import { MAX_PAGE } from "../app/domain/page-number";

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

describe("the list as the home page gives it", () => {
  test("is ready to load the page after the one opened", () => {
    expect(opened(3)).toEqual({ status: "ready", cards: [first], nextPage: 4 });
  });

  test("is finished when there are no more events", () => {
    expect(opened(3, false)).toEqual({
      status: "finished",
      cards: [first],
      nextPage: null,
    });
  });

  test("is not finished when more follow the last page that can be asked for", () => {
    expect(opened(MAX_PAGE)).toEqual({
      status: "limit",
      cards: [first],
      nextPage: null,
    });
  });
});

describe("loading more cards", () => {
  test("keeps the cards while the next page loads", () => {
    expect(after(opened(), started)).toEqual({
      status: "loading",
      cards: [first],
      nextPage: 2,
    });
  });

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

  test("keeps the same event on another day as a card of its own", () => {
    const nextDay = card("a", "2026-12-25");

    expect(after(opened(), started, arrived(2, [nextDay])).cards).toEqual([
      first,
      nextDay,
    ]);
  });

  test("moves past a page that holds only repeats", () => {
    expect(after(opened(), started, arrived(2, [first]))).toEqual({
      status: "ready",
      cards: [first],
      nextPage: 3,
    });
  });

  test("is finished when the server says there are no more", () => {
    expect(after(opened(), started, arrived(2, [second], false))).toEqual({
      status: "finished",
      cards: [first, second],
      nextPage: null,
    });
  });

  test("is finished when the last page that can be asked for has no more", () => {
    const list = after(
      opened(MAX_PAGE - 1),
      started,
      arrived(MAX_PAGE, [second], false),
    );

    expect(list.status).toBe("finished");
  });

  test("is not finished when the last page that can be asked for has more", () => {
    const list = after(
      opened(MAX_PAGE - 1),
      started,
      arrived(MAX_PAGE, [second]),
    );

    expect(list).toEqual({
      status: "limit",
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

describe("events that don't fit the list", () => {
  const loading = after(opened(), started);
  const cases: [string, EventList, EventListAction][] = [
    ["an answer for another page", loading, arrived(3, [second])],
    ["a failure for another page", loading, failed(3)],
    ["an answer when nothing is loading", opened(), arrived(2, [second])],
    ["a failure when nothing is loading", opened(), failed(2)],
    [
      "a late answer after a failure",
      after(loading, failed(2)),
      arrived(2, [second]),
    ],
    ["a second answer", after(loading, arrived(2, [second])), arrived(2, [third])],
    ["a start while a load runs", loading, started],
    ["a start when finished", opened(1, false), started],
    ["a start at the last page", opened(MAX_PAGE), started],
  ];

  test.each(cases)("%s changes nothing", (_, list, action) => {
    expect(eventListReducer(list, action)).toBe(list);
  });
});

describe("going on from what was loaded so far", () => {
  const cases: [string, EventList, EventList][] = [
    ["a list that can load more", opened(3), opened(3)],
    ["a finished list", opened(3, false), opened(3, false)],
    ["a list at the last page", opened(MAX_PAGE), opened(MAX_PAGE)],
    ["a list whose load was running", after(opened(3), started), opened(3)],
    [
      "a list whose load failed",
      after(opened(3), started, failed(4)),
      opened(3),
    ],
  ];

  test.each(cases)("%s comes back with no load running", (_, left, back) => {
    expect(startEventList(loadedSoFar(left))).toEqual(back);
  });
});

describe("a list from 09:00", () => {
  const asOf = "2026-12-24T09:00:00.000Z";

  test.each([
    ["is not outdated just before 10:00", "2026-12-24T09:59:59.999Z", false],
    ["is not outdated at 10:00", "2026-12-24T10:00:00.000Z", false],
    ["is outdated just after 10:00", "2026-12-24T10:00:00.001Z", true],
    ["is not outdated on a slow clock", "2026-12-24T08:00:00.000Z", false],
  ])("%s", (_, now, outdated) => {
    expect(isOutdated(asOf, new Date(now))).toBe(outdated);
  });
});

test("never changes the list it is given", () => {
  const frozen = (list: EventList) => {
    Object.freeze(list.cards);
    return Object.freeze(list);
  };
  const ready = frozen(opened());
  const loading = frozen(after(ready, started));

  after(loading, arrived(2, [second]));
  after(loading, failed(2));

  expect(ready).toEqual({ status: "ready", cards: [first], nextPage: 2 });
  expect(loading).toEqual({ status: "loading", cards: [first], nextPage: 2 });
});
