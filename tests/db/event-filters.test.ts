import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { runSql, temporaryUser, visitorClient } from "./database";

type Card = {
  event_id: string;
  day: string;
  is_match: boolean;
  performances: { starts_at: string }[];
};

type Filters = {
  on_weekdays?: number[];
  at_times?: string[];
  for_age?: number;
  in_categories?: string[];
  in_area?: string;
  price_limit?: number;
};

// Fixed IDs, so that leftovers of an interrupted run are removed too.
const PREFIX = "00000000-0000-4000-8000-0000000008";
const id = (n: number) => `${PREFIX}${String(n).padStart(2, "0")}`;
const removeTestEvents = `delete from public.events where id::text like '${PREFIX}%'`;

type Event = {
  id: string;
  category?: string;
  area?: string;
  ages?: [min: number | null, max: number | null];
  prices?: [min: number | null, max: number | null];
  isPublished?: boolean;
  /** Written with Sofia's offset. */
  starts: string[];
};

const events: Event[] = [];
function event(facts: Omit<Event, "id">): string {
  const added = { id: id(events.length + 1), ...facts };
  events.push(added);
  return added.id;
}

// Each group of tests has days of its own in early 2098, when Sofia is at +02.
// 3 February is a Monday, and 1 March a Saturday.
const workshopOnSaturday = event({ category: "workshop", starts: ["2098-02-08 11:00+02"] });
const workshopOnMonday = event({ category: "workshop", starts: ["2098-02-03 11:00+02"] });
const concertOnSaturday = event({ category: "concert", starts: ["2098-02-08 12:00+02"] });
const hidden = event({ category: "workshop", isPublished: false, starts: ["2098-02-08 11:00+02"] });
const onWednesday = event({ starts: ["2098-02-05 11:00+02"] });
const onFriday = event({ starts: ["2098-02-07 11:00+02"] });

const oneDay = event({
  starts: ["11:59", "12:00", "16:59", "17:00"].map((t) => `2098-02-10 ${t}+02`),
});
const twoDays = event({ starts: ["2098-02-15 16:00+02", "2098-02-16 10:00+02"] });
const afterMidnight = event({ starts: ["2098-02-15 00:30+02"] });

const LATER = "2098-02-19 11:00+02";
const from3to7 = event({ ages: [3, 7], starts: [LATER] });
const from4 = event({ ages: [4, null], starts: [LATER] });
const upTo6 = event({ ages: [null, 6], starts: [LATER] });
const freeEvent = event({ prices: [0, 0], starts: [LATER] });
const from7To12Euro = event({ prices: [7.5, 12], starts: [LATER] });
const from10Euro = event({ prices: [10, null], starts: [LATER] });
const for12Euro = event({ prices: [12, 12], starts: [LATER] });
const from0Euro = event({ prices: [0, null], starts: [LATER] });
const inLozenets = event({ area: "Лозенец", starts: [LATER] });
const inMladost = event({ area: "Младост", starts: [LATER] });

const matchOnSunday = event({ category: "workshop", ages: [3, 7], starts: ["2098-03-02 11:00+02"] });
const noAgesOnSaturday = event({ category: "concert", starts: ["2098-03-01 11:00+02"] });
const tooOldNoArea = event({ category: "workshop", ages: [8, 12], starts: ["2098-03-02 11:00+02"] });

const user = temporaryUser();
let signedIn: SupabaseClient;

beforeAll(async () => {
  const text = (value: string | null | undefined) =>
    value === null || value === undefined ? "null" : `'${value}'`;
  const pair = ([min, max]: [number | null, number | null] = [null, null]) =>
    `${min}, ${max}`;

  await runSql(
    removeTestEvents,
    `insert into public.events (id, title, category, area, age_min, age_max,
        price_min, price_max, is_published) values ${events
          .map(
            (e) =>
              `('${e.id}', 'Test filters', ${text(e.category ?? "other")}, ${text(e.area)},
                ${pair(e.ages)}, ${pair(e.prices)}, ${e.isPublished ?? true})`,
          )
          .join(", ")}`,
    `insert into public.event_performances (event_id, starts_at) values ${events
      .flatMap((e) => e.starts.map((start) => `('${e.id}', '${start}')`))
      .join(", ")}`,
  );
  signedIn = await user.signIn();
});

afterAll(async () => {
  try {
    await runSql(removeTestEvents);
  } finally {
    await user.remove();
  }
});

async function cardsWith(
  filters: Filters,
  {
    asOf = "2098-02-01T10:00:00+02:00",
    client = visitorClient(),
    size = 100,
    offset = 0,
  } = {},
): Promise<Card[]> {
  const { data, error } = await client.rpc("upcoming_event_cards", {
    as_of: asOf,
    page_size: size,
    page_offset: offset,
    ...filters,
  });
  expect(error).toBeNull();
  return data as Card[];
}

/** Which of these events are listed, in list order, and whether they match. */
async function found(ids: string[], filters: Filters, client?: SupabaseClient) {
  return (await cardsWith(filters, { client }))
    .filter((card) => ids.includes(card.event_id))
    .map((card) => [card.event_id, card.is_match]);
}

/** The UTC starts on the cards of one event. */
async function startsOf(eventId: string, filters: Filters) {
  return (await cardsWith(filters))
    .filter((card) => card.event_id === eventId)
    .flatMap((card) => card.performances.map((p) => p.starts_at));
}

test("without filters every event is a match", async () => {
  const week = [workshopOnMonday, onWednesday, onFriday, workshopOnSaturday];
  const all = week.map((eventId) => [eventId, true]);

  expect(await found(week, {})).toEqual(all);
  expect(
    await found(week, { on_weekdays: [], at_times: [], in_categories: [] }),
  ).toEqual(all);
});

describe.each([
  { who: "a visitor", client: () => visitorClient() },
  { who: "a signed-in user", client: () => signedIn },
])("for $who", ({ client }) => {
  test("two filters narrow each other, and unpublished events stay hidden", async () => {
    expect(
      await found(
        [workshopOnSaturday, workshopOnMonday, concertOnSaturday, hidden],
        { on_weekdays: [6], in_categories: ["workshop"] },
        client(),
      ),
    ).toEqual([[workshopOnSaturday, true]]);
  });
});

test("several choices in one filter widen it", async () => {
  expect(
    await found([onWednesday, onFriday, workshopOnSaturday], {
      on_weekdays: [6, 3],
    }),
  ).toEqual([
    [onWednesday, true],
    [workshopOnSaturday, true],
  ]);
  expect(
    await found([workshopOnSaturday, concertOnSaturday, onFriday], {
      in_categories: ["concert", "workshop"],
    }),
  ).toEqual([
    [workshopOnSaturday, true],
    [concertOnSaturday, true],
  ]);
});

describe("day and time", () => {
  test.each([
    [["morning"], ["09:59"]],
    [["afternoon"], ["10:00", "14:59"]],
    [["evening"], ["15:00"]],
    [["morning", "evening"], ["09:59", "15:00"]],
  ])("%j has its limits in Sofia time", async (at_times, utc) => {
    expect(await startsOf(oneDay, { at_times })).toEqual(
      utc.map((time) => `2098-02-10T${time}:00Z`),
    );
  });

  test("belong to the same performance", async () => {
    expect(
      await startsOf(twoDays, { on_weekdays: [6], at_times: ["morning"] }),
    ).toEqual([]);
    expect(
      await startsOf(twoDays, { on_weekdays: [6], at_times: ["afternoon"] }),
    ).toEqual(["2098-02-15T14:00:00Z"]);
  });

  test("just after midnight are those of the new day", async () => {
    expect(await startsOf(afterMidnight, { on_weekdays: [6] })).toHaveLength(1);
    expect(await startsOf(afterMidnight, { on_weekdays: [5] })).toEqual([]);
  });

  test("on a Sunday is day 7", async () => {
    expect(await startsOf(twoDays, { on_weekdays: [7] })).toEqual([
      "2098-02-16T08:00:00Z",
    ]);
  });
});

describe("age", () => {
  test.each([
    [2, [upTo6]],
    [3, [from3to7, upTo6]],
    [7, [from3to7, from4]],
    [8, [from4]],
    [12, [from4]],
    [0, [upTo6]],
  ])("%i fits the ranges it is in", async (for_age, fitting) => {
    expect(await found([from3to7, from4, upTo6], { for_age })).toEqual(
      fitting.map((eventId) => [eventId, true]),
    );
  });
});

describe("price", () => {
  const priced = [freeEvent, from7To12Euro, from10Euro, for12Euro, from0Euro];

  test("up to a limit looks at the lowest price", async () => {
    expect(await found(priced, { price_limit: 10 })).toEqual(
      [freeEvent, from7To12Euro, from10Euro, from0Euro].map((e) => [e, true]),
    );
  });

  test("free means free for everyone", async () => {
    expect(await found(priced, { price_limit: 0 })).toEqual([
      [freeEvent, true],
      [from0Euro, false],
    ]);
  });
});

test("an area is the one that is stated", async () => {
  expect(
    await found([inLozenets, inMladost, freeEvent], { in_area: "Лозенец" }),
  ).toEqual([
    [inLozenets, true],
    [freeEvent, false],
  ]);
});

describe("events that may not match", () => {
  const all = [matchOnSunday, noAgesOnSaturday, tooOldNoArea];

  test("come after all matches, also when they are earlier", async () => {
    expect(await found(all, { for_age: 5 })).toEqual([
      [matchOnSunday, true],
      [noAgesOnSaturday, false],
    ]);
  });

  test("aren't listed when another filter rules them out", async () => {
    expect(
      await found(all, { for_age: 5, in_categories: ["workshop"] }),
    ).toEqual([[matchOnSunday, true]]);
  });

  test("aren't listed when another stated detail doesn't fit", async () => {
    expect(await found(all, { for_age: 5, in_area: "Лозенец" })).toEqual([
      [noAgesOnSaturday, false],
      [matchOnSunday, false],
    ]);
  });

  test("stay after the matches across pages", async () => {
    const filters = { for_age: 5 };
    const whole = await cardsWith(filters);
    const parts = [];
    for (let offset = 0; offset < whole.length; offset += 3) {
      parts.push(...(await cardsWith(filters, { size: 3, offset })));
    }

    expect(parts).toEqual(whole);
    const matches = whole.map((card) => card.is_match);
    expect(matches).toEqual([...matches].sort((a, b) => Number(b) - Number(a)));
    expect(new Set(matches).size).toBe(2);
  });
});
