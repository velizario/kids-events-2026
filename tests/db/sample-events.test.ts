import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, test } from "vitest";

import { AREA_NAMES } from "../../app/domain/event-filters";
import { runSql } from "./database";

type Facts = {
  events: {
    id: string;
    title: string;
    category: string;
    area: string | null;
    age_min: number | null;
    age_max: number | null;
    price_min: number | null;
    price_max: number | null;
    description: string | null;
    venue: string | null;
    address: string | null;
    organiser: string | null;
    organiser_url: string | null;
    is_published: boolean;
    checked_days_ago: number | null;
  }[];
  performances: {
    event_id: string;
    has_end: boolean;
    is_ahead: boolean;
    days_ahead: number;
    sofia_time: string;
  }[];
  // As a visitor gets them.
  cards: {
    event_id: string;
    day: string;
    performances: unknown[];
    unchecked_since: string | null;
  }[];
  counts_after_one_run: [events: number, performances: number];
  ids_after_one_run: string[];
  others_before: string;
  others_after: string;
};

const sample = "id::text like '5eed0000-%'";
const sampleChild = "event_id::text like '5eed0000-%'";
const unrelated = "00000000-0000-4000-8000-000000000401";
// What the second run has to undo, besides dates that are two weeks old: a
// sample that the file no longer has, and a sample whose dates have passed.
const dropped = "5eed0000-0000-4000-8000-000000009999";
const passed = "5eed0000-0000-4000-8000-000000000001";

// Runs the file twice, with stale samples in between, and reads the outcome, then fails on purpose: the facts
// leave in the error message, and nothing stays in the database.
async function runSeedAndUndo(): Promise<Facts> {
  const seed = readFileSync(
    new URL("../../supabase/seed.sql", import.meta.url),
    "utf8",
  );
  const others = `(select md5(coalesce(string_agg(line, ',' order by line), ''))
    from (
      select e::text as line from public.events e where not e.${sample}
      union all
      select p::text from public.event_performances p where not p.${sampleChild}
    ) as records)`;
  const counts = `jsonb_build_array(
    (select count(*) from public.events where ${sample}),
    (select count(*) from public.event_performances where ${sampleChild}))`;

  const block = `declare
    seed text := $file$${seed}$file$;
    others_before text;
    counts_after_one_run jsonb;
    ids_after_one_run jsonb;
    cards jsonb;
    facts jsonb;
  begin
    insert into public.events (id, title, category, is_published)
      values ('${unrelated}', 'Test unrelated', 'other', true);
    insert into public.event_performances (event_id, starts_at)
      values ('${unrelated}', '2099-06-01 11:00+03');
    others_before := ${others};

    execute seed;
    counts_after_one_run := ${counts};
    select jsonb_agg(id) into ids_after_one_run
      from public.events where ${sample};
    -- Two weeks back, by way of a time far from all samples: the unique start is
    -- checked row by row, so a direct move can meet a date that hasn't moved yet.
    update public.event_performances
      set starts_at = starts_at - interval '1000 days',
        ends_at = ends_at - interval '1000 days'
      where ${sampleChild};
    update public.event_performances
      set starts_at = starts_at + interval '986 days',
        ends_at = ends_at + interval '986 days'
      where ${sampleChild};
    insert into public.events (id, title, category, is_published)
      values ('${dropped}', 'Тест', 'other', true);
    update public.event_performances
      set starts_at = starts_at - interval '1 year',
        ends_at = ends_at - interval '1 year'
      where event_id = '${passed}';
    execute seed;

    set local role anon;
    select coalesce(jsonb_agg(to_jsonb(c)), '[]') into cards
      from generate_series(0, 900, 100) as page_offset,
        public.upcoming_event_cards(now(), 100, page_offset) as c
      where c.${sampleChild};
    reset role;

    facts := jsonb_build_object(
      'events', (select coalesce(jsonb_agg(to_jsonb(e) || jsonb_build_object(
          'checked_days_ago', extract(day from now() - e.checked_at))), '[]')
        from public.events e where e.${sample}),
      'performances', (select coalesce(jsonb_agg(jsonb_build_object(
          'event_id', p.event_id,
          'has_end', p.ends_at is not null,
          'is_ahead', p.starts_at > now(),
          'days_ahead', (p.starts_at at time zone 'Europe/Sofia')::date
            - (now() at time zone 'Europe/Sofia')::date,
          'sofia_time', to_char(p.starts_at at time zone 'Europe/Sofia', 'HH24:MI')
        )), '[]')
        from public.event_performances p where p.${sampleChild}),
      'cards', cards,
      'counts_after_one_run', counts_after_one_run,
      'ids_after_one_run', ids_after_one_run,
      'others_before', others_before,
      'others_after', ${others});
    raise exception 'FACTS:%:FACTS',
      translate(encode(convert_to(facts::text, 'UTF8'), 'base64'), chr(10), '');
  end`;

  try {
    await runSql(block);
  } catch (error) {
    const found = /FACTS:([A-Za-z0-9+/=]+):FACTS/.exec(String(error));
    if (!found) throw error;
    return JSON.parse(Buffer.from(found[1]!, "base64").toString()) as Facts;
  }
  throw new Error("The block should have failed and undone everything.");
}

describe("sample events", () => {
  let facts: Facts;

  beforeAll(async () => {
    facts = await runSeedAndUndo();
  });

  const published = () => facts.events.filter((event) => event.is_published);

  test("give at least 60 upcoming cards, all starting later", () => {
    expect(facts.cards.length).toBeGreaterThanOrEqual(60);
    expect(facts.performances.filter((p) => !p.is_ahead)).toEqual([]);
  });

  test("fill all seven weekdays, weekends about as much as weekdays", () => {
    const days = facts.cards.map((card) => new Date(card.day).getUTCDay());
    expect(new Set(days).size).toBe(7);
    const weekendShare = days.filter((d) => d % 6 === 0).length / days.length;
    expect(weekendShare).toBeGreaterThanOrEqual(0.4);
    expect(weekendShare).toBeLessThanOrEqual(0.6);
  });

  test("use every category, with Bulgarian titles", () => {
    expect(new Set(published().map((event) => event.category))).toEqual(
      new Set([
        "theatre",
        "workshop",
        "concert",
        "museum",
        "festival",
        "sport",
        "other",
      ]),
    );
    for (const { title } of facts.events) expect(title).toMatch(/[а-я]/);
  });

  test("include an unpublished event, which visitors don't get", () => {
    const hidden = facts.events.filter((event) => !event.is_published);
    expect(hidden).toHaveLength(1);
    const id = hidden[0]!.id;
    expect(facts.performances.map((p) => p.event_id)).toContain(id);
    expect(facts.cards.map((card) => card.event_id)).not.toContain(id);
  });

  test("include a marked event, and one that left the list for its last check", () => {
    const old = (days: number) =>
      published().filter(({ checked_days_ago: ago }) => ago === days);
    const cards = (days: number) =>
      facts.cards.filter((card) => card.event_id === old(days)[0]?.id);

    expect(old(0)).toHaveLength(1);
    expect(old(4)).toHaveLength(1);
    expect(old(11)).toHaveLength(1);
    expect(cards(0)[0]).toMatchObject({ unchecked_since: null });
    expect(cards(4)[0]).toMatchObject({
      unchecked_since: expect.any(String),
    });
    expect(cards(11)).toEqual([]);
    expect(facts.performances.map((p) => p.event_id)).toContain(old(11)[0]!.id);
  });

  test("include an event that is there twice, and the list shows one of them", () => {
    const twins = published().filter(({ title }) =>
      /^таралежът, който търсеше есента$/i.test(title),
    );
    const [collected, sent] = twins.sort((one) =>
      one.checked_days_ago === null ? 1 : -1,
    );
    const listed = facts.cards.map((card) => card.event_id);

    expect(twins).toHaveLength(2);
    expect(listed).toContain(collected!.id);
    expect(listed).not.toContain(sent!.id);
    expect(facts.performances.map((p) => p.event_id)).toContain(sent!.id);
  });

  test("include several performances on a day and several days of an event", () => {
    expect(facts.cards.some((card) => card.performances.length >= 2)).toBe(true);
    const ids = facts.cards.map((card) => card.event_id);
    expect(ids.length).toBeGreaterThan(new Set(ids).size);
  });

  test("show every kind of price and age, and missing details", () => {
    const prices = published().map(({ price_min: min, price_max: max }) => {
      if (min === null) return "missing";
      if (max === null) return "from";
      if (min !== max) return "range";
      return min === 0 ? "free" : "single";
    });
    expect(new Set(prices)).toEqual(
      new Set(["missing", "from", "free", "single", "range"]),
    );
    const ages = published().map(({ age_min: min, age_max: max }) => {
      if (min === null) return max === null ? "missing" : "up to";
      return max === null ? "over" : "closed";
    });
    expect(new Set(ages)).toEqual(
      new Set(["missing", "up to", "over", "closed"]),
    );
    expect(published().some((event) => event.area === null)).toBe(true);
    expect(new Set(facts.performances.map((p) => p.has_end))).toEqual(
      new Set([true, false]),
    );
  });

  test("are only in areas that the list can be filtered by", () => {
    const areas = facts.events.map((event) => event.area);

    expect([null, ...Object.values(AREA_NAMES)]).toEqual(
      expect.arrayContaining(areas),
    );
  });

  test("have all, none and some of the details, with made-up links", () => {
    const details = published().map((event) => [
      event.description,
      event.venue,
      event.address,
      event.organiser,
      event.organiser_url,
    ]);
    expect(details.some((all) => all.every((one) => one !== null))).toBe(true);
    expect(details.some((all) => all.every((one) => one === null))).toBe(true);
    expect(
      published().some((e) => e.venue !== null && e.address === null),
    ).toBe(true);

    const links = facts.events.flatMap((e) => e.organiser_url ?? []);
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toMatch(/^https:\/\/example\.org\//);
    }
  });

  // The exact times: a wrong offset on any of the sample days shifts them.
  test("start at the Sofia times that the file states", () => {
    const stated = [
      "09:30",
      "10:00",
      "10:30",
      "11:00",
      "11:30",
      "12:00",
      "14:00",
      "16:00",
      "17:00",
      "17:30",
      "17:45",
      "18:00",
      "19:00",
    ];
    const found = new Set(facts.performances.map((p) => p.sofia_time));
    expect([...found].sort()).toEqual(stated);
  });

  test("replace the earlier samples and touch nothing else", () => {
    expect(facts.events.length).toBeGreaterThan(0);
    expect(facts.counts_after_one_run).toEqual([
      facts.events.length,
      facts.performances.length,
    ]);
    expect(facts.events.map((event) => event.id)).not.toContain(dropped);
    const renewed = facts.performances.filter((p) => p.event_id === passed);
    expect(renewed.length).toBeGreaterThan(0);
    expect(renewed.filter((p) => !p.is_ahead)).toEqual([]);
    expect(facts.others_after).toBe(facts.others_before);
  });

  test("renew samples that are two weeks old, under the same IDs", () => {
    const ids = facts.events.map((event) => event.id);
    expect(ids.sort()).toEqual(facts.ids_after_one_run.sort());
    const starts = facts.performances.map(
      (p) => `${p.event_id} ${p.days_ahead} ${p.sofia_time}`,
    );
    expect(new Set(starts).size).toBe(starts.length);
    const days = facts.performances.map((p) => p.days_ahead);
    expect(Math.min(...days)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...days)).toBeLessThanOrEqual(42);
  });
});
