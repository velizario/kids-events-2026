import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { runSql, visitorClient } from "./database";

// Every source starts like this, and every ID is remembered.
const SOURCE = "test-repeat";
const ids: string[] = [];
const removeAll = () => [
  `delete from public.events where source like '${SOURCE}%'
    or id = any ('{${ids.join(",")}}'::uuid[])`,
  `delete from public.collection_sources where name like '${SOURCE}%'`,
];

const visitor = visitorClient();
const quoted = (value: string | number | null) =>
  value === null ? "null" : `'${value}'`;

type Given = {
  /** Which one it is in the results. */
  name: string;
  source: string | null;
  title?: string;
  venue?: string | null;
  address?: string | null;
  starts?: string[];
  age?: number | null;
  created?: string;
  published?: boolean;
  checked?: string;
};

const names = new Map<string, string>();

/** Stores the events. Unless said otherwise they are all the same one. */
async function given(...events: Given[]) {
  await runSql(
    ...events.flatMap(
      ({
        name,
        source,
        title = "Лешникотрошачката",
        venue = "Голяма зала",
        address = "бул. „Дондуков“ 30",
        starts = ["2094-01-10 11:00"],
        age = null,
        created = "2026-01-01",
        published = true,
        checked = "2094-01-01",
      }) => {
        const id = randomUUID();
        ids.push(id);
        names.set(id, name);
        return [
          `insert into public.events (id, title, category, venue, address,
              age_min, created_at, is_published, source, source_key, checked_at)
            values ('${id}', ${quoted(title)}, 'theatre', ${quoted(venue)},
              ${quoted(address)}, ${quoted(age)}, '${created}', ${published},
              ${source ? `'${source}', '${name}', '${checked}'` : "null, null, null"})`,
          ...starts.map(
            (start) =>
              `insert into public.event_performances (event_id, starts_at)
                values ('${id}', '${start}'::timestamp at time zone 'Europe/Sofia')`,
          ),
        ];
      },
    ),
  );
}

/** The cards of these events in January 2094, as "name day". */
async function cards(filters: object = {}) {
  const { data, error } = await visitor.rpc("upcoming_event_cards", {
    as_of: "2094-01-02T00:00:00Z",
    page_size: 100,
    page_offset: 0,
    ...filters,
  });
  expect(error).toBeNull();
  return (data as { event_id: string; day: string }[])
    .filter(({ event_id }) => names.has(event_id))
    .map(({ event_id, day }) => `${names.get(event_id)} ${day.slice(8)}`)
    .sort();
}

beforeEach(async () => {
  await runSql(...removeAll());
  names.clear();
});
afterAll(() => runSql(...removeAll()));

const A = `${SOURCE}-a`;
const B = `${SOURCE}-b`;

test("Two sources: one card, for the older record", async () => {
  await given(
    { name: "newer", source: A, created: "2026-01-02" },
    { name: "older", source: B },
  );

  expect(await cards()).toEqual(["older 10"]);
});

test("Sent and collected: the collected one, also if it is newer", async () => {
  await given(
    { name: "sent", source: null },
    { name: "collected", source: A, created: "2026-05-01" },
  );

  expect(await cards()).toEqual(["collected 10"]);
});

describe("the same event written differently", () => {
  test.each<[string, Partial<Given>]>([
    ["title in capitals with quotes", { title: "„ЛЕШНИКОТРОШАЧКАТА“ " }],
    ["another venue name at the same address", { venue: "Опера" }],
    [
      "an address with town, postal code and other punctuation",
      { venue: "Опера", address: '1000 София, булевард "Дондуков" №30' },
    ],
    ["no address in the same venue", { address: null, venue: "голяма  зала" }],
  ])("%s", async (_, written) => {
    await given(
      { name: "one", source: A },
      { name: "two", source: B, created: "2026-01-02", ...written },
    );

    expect(await cards()).toEqual(["one 10"]);
  });
});

describe("different events are both there", () => {
  test.each<[string, Partial<Given>]>([
    ["Another place", { venue: "Салон", address: "ул. „Гурко“ 14" }],
    ["the same venue name at another address", { address: "ул. „Гурко“ 14" }],
    ["another number", { venue: "Салон", address: "бул. „Дондуков“ 31" }],
    ["another time", { starts: ["2094-01-10 11:30"] }],
    ["another title", { title: "Лешникотрошачката 2" }],
    ["a title with one more word", { title: "Лешникотрошачката град София" }],
    ["a title with a number", { title: "1001 Лешникотрошачката" }],
    ["place not known", { venue: null, address: null }],
    ["an address with nothing but the town", { venue: null, address: "София" }],
    ["the same source", { source: A }],
  ])("%s", async (_, different) => {
    await given(
      { name: "one", source: A },
      { name: "two", source: B, created: "2026-01-02", ...different },
    );

    expect(await cards()).toEqual(["one 10", "two 10"]);
  });

  test("both without a place", async () => {
    const nowhere = { venue: null, address: null };
    await given(
      { name: "one", source: A, ...nowhere },
      { name: "two", source: B, ...nowhere },
    );

    expect(await cards()).toEqual(["one 10", "two 10"]);
  });
});

test("More dates in one of them: one card on each day", async () => {
  await given(
    {
      name: "source",
      source: A,
      starts: ["2094-01-09 11:00", "2094-01-10 11:00"],
    },
    {
      name: "sent",
      source: null,
      starts: ["2094-01-10 11:00", "2094-01-11 11:00"],
    },
  );

  expect(await cards()).toEqual(["sent 11", "source 09", "source 10"]);
});

describe("The preferred one isn't shown", () => {
  test.each<[string, Partial<Given>, string[]]>([
    ["hidden", { published: false }, []],
    ["not checked for more than 10 days", { checked: "2093-12-20" }, []],
    [
      "from a source that is off",
      {},
      [`insert into public.collection_sources (name) values ('${A}')`],
    ],
  ])("%s", async (_, preferred, statements) => {
    await given(
      { name: "preferred", source: A, ...preferred },
      { name: "other", source: null },
    );
    if (statements.length > 0) await runSql(...statements);

    expect(await cards()).toEqual(["other 10"]);
  });
});

test("a filter that only the repeat fits doesn't bring it back", async () => {
  await given(
    { name: "for 9", source: A, age: 9 },
    { name: "for 3", source: null, age: 3 },
  );

  expect(await cards({ for_age: 4 })).toEqual([]);
  expect(await cards({ for_age: 10 })).toEqual(["for 9 10"]);
});

test("a repeat leaves no gap on a page", async () => {
  await given(
    { name: "one", source: A },
    { name: "repeat", source: null },
    { name: "next", source: null, title: "Друго", starts: ["2094-01-10 12:00"] },
  );
  const page = (page_offset: number) =>
    cards({ page_size: 1, page_offset, in_categories: ["theatre"] });

  expect(await page(0)).toEqual(["one 10"]);
  expect(await page(1)).toEqual(["next 10"]);
});

test("Address of the other version: its page has all its dates", async () => {
  await given(
    { name: "collected", source: A },
    { name: "sent", source: null },
  );
  const [sentId] = [...names].find(([, name]) => name === "sent")!;

  const { data } = await visitor.rpc("event_details", {
    wanted_id: sentId,
    as_of: "2094-01-02T00:00:00Z",
  });

  expect(data).toMatchObject([{ performances: [{}] }]);
});
