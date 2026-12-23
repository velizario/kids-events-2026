import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { runSql } from "./database";

const migration = readFileSync(
  new URL(
    "../../supabase/migrations/20261223130000_remove_made_up_events.sql",
    import.meta.url,
  ),
  "utf8",
);

const madeUp = "5eed0000-0000-4000-8000-000000009998";
const others = [
  "00000000-0000-4000-8000-000000000701",
  // Almost the ID of a made-up event.
  "5eed0000-0000-4000-9000-000000000001",
];

/** Everything that isn't made up, as one text that changes with any of it. */
const recordsOfOthers = `(select md5(string_agg(line, ',' order by line))
  from (
    select e::text as line from public.events e
      where not starts_with(e.id::text, '5eed0000-0000-4000-8000-')
    union all
    select p::text from public.event_performances p
      where not starts_with(p.event_id::text, '5eed0000-0000-4000-8000-')
  ) as records)`;

type Outcome = {
  made_up_before: number;
  made_up_after: number;
  dates_after: number;
  others_unchanged: boolean;
};

// Runs the migration and then fails on purpose: the outcome leaves in the error
// message, and nothing stays in the database.
async function runMigrationAndUndo(): Promise<Outcome> {
  const count = (table: string, column: string) =>
    `(select count(*) from public.${table}
      where starts_with(${column}::text, '5eed0000-0000-4000-8000-'))`;

  const block = `declare
    others_before text;
    made_up_before integer;
  begin
    insert into public.events (id, title, category, is_published)
      select id::uuid, 'Test', 'other', true
      from unnest('{${[madeUp, ...others].join()}}'::text[]) as id;
    insert into public.event_performances (event_id, starts_at)
      select id::uuid, '2099-06-01 11:00+03'
      from unnest('{${[madeUp, ...others].join()}}'::text[]) as id;
    others_before := ${recordsOfOthers};
    made_up_before := ${count("events", "id")};

    execute $file$${migration}$file$;

    raise exception 'OUTCOME:%:OUTCOME', jsonb_build_object(
      'made_up_before', made_up_before,
      'made_up_after', ${count("events", "id")},
      'dates_after', ${count("event_performances", "event_id")},
      'others_unchanged', others_before = ${recordsOfOthers});
  end`;

  try {
    await runSql(block);
  } catch (error) {
    // The CLI may print the message with escaped quotes.
    const found = /OUTCOME:(\{.*?\}):OUTCOME/.exec(
      String(error).replaceAll("\\", ""),
    );
    if (!found) throw error;
    return JSON.parse(found[1]) as Outcome;
  }
  throw new Error("The block should have failed and undone everything.");
}

test("First deployment without samples: they go, and all else stays", async () => {
  const { made_up_before, ...after } = await runMigrationAndUndo();

  expect(made_up_before).toBeGreaterThan(0);
  expect(after).toEqual({
    made_up_after: 0,
    dates_after: 0,
    others_unchanged: true,
  });
});
