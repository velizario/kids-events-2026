import { afterAll, beforeAll, expect, test } from "vitest";
import { collect, storeIn, switchIn } from "../../collector/collect";
import { savedPageAt } from "../saved-pages";
import { jobClient, runSql, visitorClient } from "./database";

// The whole path of a collection, from the saved pages to what a visitor gets.
// Its own source, so that events of the real one stay as they are.
const SOURCE = "test-collect";
const removeTestEvents = [
  `delete from public.events where source = '${SOURCE}'`,
  `delete from public.collection_sources where name = '${SOURCE}'`,
];

// The calendar repeats after 56 years. So the pages keep their weekdays, and
// their performances are upcoming for the database whenever the test runs.
const YEARS_LATER = 56;
const moveYears = (text: string, by: number) =>
  text.replace(/\b20\d\d\b/g, (year) => String(Number(year) + by));

/** After the first performance on the pages, and before all the others. */
const NOW = new Date("2082-12-10T03:17:00Z");

beforeAll(() =>
  runSql(
    ...removeTestEvents,
    `insert into public.collection_sources (name, is_enabled)
      values ('${SOURCE}', true)`,
  ),
);
afterAll(() => runSql(...removeTestEvents));

async function collectSavedPages() {
  const client = await jobClient();
  const store = storeIn(client);
  const log: Record<string, unknown>[] = [];
  const exitCode = await collect({
    // Only the form of these two counts: the store has the local key.
    env: {
      SUPABASE_PROJECT_REF: "madeupprojectref1234",
      SUPABASE_COLLECTOR_KEY: "sb_secret_made-up_key",
    },
    openSource: () => async (url) =>
      moveYears(savedPageAt(moveYears(url, -YEARS_LATER)), YEARS_LATER),
    openSwitch: () => (source) =>
      switchIn(client)(source.replace("sofia-puppet-theatre", SOURCE)),
    openStore: () => (collection) => store({ ...collection, source: SOURCE }),
    now: () => NOW,
    print: (line) => log.push(JSON.parse(line)),
  });
  // The database notes its own time, and the list leaves out what was checked
  // years before the moment it is asked for.
  await runSql(`update public.events set checked_at = '${NOW.toISOString()}'
    where source = '${SOURCE}'`);
  return { exitCode, stored: log.at(-1)?.stored };
}

async function visitorsCards() {
  const { data, error } = await visitorClient().rpc("upcoming_event_cards", {
    as_of: NOW.toISOString(),
    page_size: 100,
    page_offset: 0,
  });
  expect(error).toBeNull();
  // Leftovers of other test files are later.
  return (data as Record<string, unknown>[]).filter(
    ({ day }) => String(day) < "2083-03-01",
  );
}

const at = (...times: string[]) =>
  times.map((time) => ({ starts_at: `${time}:00Z`, ends_at: null }));

test("the theatre's pages become events that a visitor sees", async () => {
  expect(await collectSavedPages()).toEqual({
    exitCode: 0,
    stored: {
      events_added: 6,
      events_changed: 0,
      performances_added: 10,
      performances_removed: 0,
      performances_kept: 0,
    },
  });

  const cards = await visitorsCards();
  const fox = { title: "Лисичката и луната", category: "theatre", age_min: 4 };
  const cloud = { title: "ОБЛАЧЕТО БУМ", category: "theatre", age_min: 3 };
  expect(cards).toMatchObject([
    // In both halls at the same time.
    { ...fox, day: "2082-12-12", performances: at("2082-12-12T09:00") },
    { ...fox, day: "2082-12-12", performances: at("2082-12-12T09:00") },
    {
      ...cloud,
      day: "2082-12-13",
      performances: at("2082-12-13T08:30", "2082-12-13T09:30"),
    },
    {
      title: "Зимна творческа работилница",
      category: "workshop",
      age_min: 5,
      day: "2082-12-20",
      performances: at("2082-12-20T10:00"),
    },
    {
      title: "Песента на щурчето",
      age_min: 5,
      day: "2082-12-27",
      performances: at("2082-12-27T09:00"),
    },
    { ...fox, day: "2083-01-10", performances: at("2083-01-10T09:00") },
    { ...cloud, day: "2083-01-13", performances: at("2083-01-13T07:30") },
    {
      title: "Голямото пътешествие",
      age_min: null,
      day: "2083-01-16",
      performances: at("2083-01-16T15:00"),
    },
    { ...fox, day: "2083-01-30", performances: at("2083-01-30T09:00") },
  ]);

  const { data, error } = await visitorClient().rpc("event_details", {
    wanted_id: cards[5].event_id,
    as_of: NOW.toISOString(),
  });
  expect(error).toBeNull();
  expect(data).toMatchObject([
    {
      ...fox,
      area: null,
      age_max: null,
      price_min: null,
      price_max: null,
      description: expect.stringMatching(/^Една любопитна лисичка/),
      venue: "Салон „Ген. Гурко“",
      address: "ул. „Ген. Гурко“ 14",
      organiser: "Столичен куклен театър",
      organiser_url: `https://sofiapuppet.com/${encodeURIComponent("лисичката-и-луната")}___101`,
      performances: at("2082-12-12T09:00", "2083-01-10T09:00"),
    },
  ]);
});

test("a second collection leaves the same events at the same addresses", async () => {
  await collectSavedPages();
  const before = await visitorsCards();

  const { exitCode, stored } = await collectSavedPages();

  expect(exitCode).toBe(0);
  expect(stored).toEqual({
    events_added: 0,
    events_changed: 0,
    performances_added: 0,
    performances_removed: 0,
    performances_kept: 10,
  });
  expect(before).toHaveLength(9);
  expect(await visitorsCards()).toEqual(before);
});
