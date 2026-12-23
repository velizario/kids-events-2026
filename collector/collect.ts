// Collects the programme of a source, once a day in the pipeline:
// `node collector/collect.ts`. Everything is read before anything is stored, and
// the first failure ends it without changing an event.
import { randomUUID } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Environment } from "../scripts/deployment-settings.ts";
import { readSettings, type Settings } from "./collection-settings.ts";
import { createPageFetcher, type FetchPage } from "./fetch-page.ts";
import {
  type CollectedEvent,
  type Month,
  type ProgrammeEntry,
  programmeUrl,
  readProgramme,
  readShow,
  type Show,
  type Skipped,
  toEvents,
} from "./puppet-theatre.ts";
import type { Source } from "./sources.ts";

/** What a source has from `fromDay` until the day before `untilDay`. */
export type Collection = {
  source: string;
  fromDay: string;
  untilDay: string;
  events: CollectedEvent[];
  acceptFewer: boolean;
};

/** Stores all of it or fails. Returns the numbers for the log. */
export type Store = (collection: Collection) => Promise<unknown>;

type Log = (message: string, details?: Record<string, unknown>) => void;

const REPOSITORY = fileURLToPath(new URL("..", import.meta.url));
const MONTHS_READ = 3;
/** With fewer shows it can be chance that all of them lack something. */
const ENOUGH_SHOWS = 5;
/** A gateway may answer with a whole page instead of a message. */
const LONGEST_ERROR = 500;

/** Returns the exit code: 0 when the collection was stored. */
export async function collect({
  env,
  openSource,
  openStore,
  now,
  print,
  root = REPOSITORY,
}: {
  env: Environment;
  openSource: (source: Source) => FetchPage;
  openStore: (settings: Settings) => Store;
  now: () => Date;
  print: (line: string) => void;
  root?: string;
}): Promise<0 | 1> {
  const run = randomUUID();
  let secrets: string[] = [];
  const withoutSecrets = (text: string) =>
    secrets.reduce((hidden, secret) => hidden.replaceAll(secret, "***"), text);
  const log: Log = (message, details) =>
    print(withoutSecrets(JSON.stringify({ run, message, ...details })));
  // Cut after hiding: half a secret wouldn't be found any more.
  const logFailure = (message: string, error: unknown) =>
    log(message, {
      error: withoutSecrets(messageOf(error)).slice(0, LONGEST_ERROR),
    });

  const result = readSettings(env);
  if ("problems" in result) {
    log("Failed: checking the settings. Nothing has changed.", result);
    return 1;
  }
  const { settings } = result;
  const { source, acceptFewer } = settings;
  secrets = [settings.key, settings.projectRef];

  if (!existsSync(join(root, source.record))) {
    log("Failed: checking the source's record. Nothing has changed.", {
      error: `${source.record} doesn't exist. It has to say that the source allows this.`,
    });
    return 1;
  }

  const startedAt = sofiaTime(now());
  const months = monthsFrom(startedAt);
  log("Started", { source: source.name, acceptFewer });

  let events: CollectedEvent[];
  try {
    events = await readEvents(openSource(source), months, startedAt, log);
  } catch (error) {
    logFailure("Failed: reading the source. Nothing has changed.", error);
    return 1;
  }

  try {
    const stored = await openStore(settings)({
      source: source.name,
      fromDay: firstDayOf(months[0]),
      untilDay: firstDayOf(monthAfter(months[months.length - 1])),
      events,
      acceptFewer,
    });
    log("Stored", { stored });
    return 0;
  } catch (error) {
    // After a time limit we can't know whether the database still finished.
    logFailure("Failed: storing the collection.", error);
    return 1;
  }
}

/** The store in our database. */
export function storeIn(client: SupabaseClient, timeoutMs = 30_000): Store {
  return async ({ source, fromDay, untilDay, events, acceptFewer }) => {
    const { data, error, status } = await client
      .rpc("store_collection", {
        collected_source: source,
        from_day: fromDay,
        until_day: untilDay,
        collected_events: events,
        accept_fewer: acceptFewer,
      })
      .abortSignal(AbortSignal.timeout(timeoutMs));
    if (!error) {
      // The library also takes some empty answers for a success.
      if (!data || Array.isArray(data)) {
        throw new Error(`HTTP ${status}: no numbers of what was stored`);
      }
      return data;
    }

    if (error.code === "KE001") {
      throw new Error(
        `${error.message}. That is more than half, so the source may be broken. Nothing has changed. ` +
          "Compare the source's own site with ours. If the performances are really gone, open " +
          'Actions > Collect events > Run workflow on GitHub and tick "accept fewer performances".',
      );
    }
    if (error.code) throw new Error(`${error.message} (${error.code})`);
    if (status > 0) {
      // Not from the database itself, so it can be anything.
      const answer = error.message ?? JSON.stringify(error);
      throw new Error(`HTTP ${status}: ${answer.replace(/\s+/g, " ")}`);
    }
    // No answer came, and only the details say why.
    const cause = /Caused by: .*/.exec(error.details)?.[0];
    throw new Error(cause ? `${error.message} (${cause})` : error.message);
  };
}

/** Reads the months and then each show in them once. */
async function readEvents(
  fetchPage: FetchPage,
  months: Month[],
  startedAt: string,
  log: Log,
): Promise<CollectedEvent[]> {
  async function read<T>(url: string, reader: (html: string) => T): Promise<T> {
    const html = await fetchPage(url);
    log("Page read", { url });
    try {
      return reader(html);
    } catch (error) {
      throw new Error(`${url}: ${messageOf(error)}`, { cause: error });
    }
  }

  const skipped: Skipped[] = [];
  const events: CollectedEvent[] = [];
  const shows = new Map<string, Show>();
  const entriesByShow = new Map<string, ProgrammeEntry[]>();
  for (const month of months) {
    const programme = await read(programmeUrl(month), (html) =>
      readProgramme(html, month),
    );
    skipped.push(...programme.skipped);
    for (const entry of programme.entries) {
      // Both are Sofia times written the same way.
      if (entry.startsAt <= startedAt) continue;
      const entries = entriesByShow.get(entry.showId);
      if (entries) entries.push(entry);
      else entriesByShow.set(entry.showId, [entry]);
    }
  }

  try {
    for (const [showId, entries] of entriesByShow) {
      shows.set(showId, await read(entries[0].url, readShow));
      const found = toEvents(entries, shows);
      events.push(...found.events);
      // It names a show once, and the log counts performances.
      for (const show of found.skipped) {
        skipped.push(...entries.map(() => show));
      }
    }
  } finally {
    // Also when a page fails: it helps to find out why.
    logSkipped(skipped, log);
  }
  checkShows([...shows.values()], log);
  return events;
}

function logSkipped(skipped: Skipped[], log: Log) {
  const byTitle = new Map<
    string,
    { title: string; reason: string; performances: number }
  >();
  for (const { title, reason } of skipped) {
    const key = JSON.stringify([title, reason]);
    const same = byTitle.get(key);
    if (same) same.performances += 1;
    else byTitle.set(key, { title, reason, performances: 1 });
  }
  for (const details of byTitle.values()) log("Skipped", details);
}

/**
 * Logs what the shows lack. Fails if all of them lack the same part: the pages
 * still look right then, but parents would lose that part everywhere.
 */
function checkShows(shows: Show[], log: Log) {
  for (const { title, whyNoDescription } of shows) {
    if (whyNoDescription) {
      log("Show without a description", { title, reason: whyNoDescription });
    }
  }

  if (shows.length === 0) return;
  const parts = [
    { name: "an age", isThere: ({ ageMin }: Show) => ageMin !== null },
    {
      name: "a text about the show",
      isThere: ({ whyNoDescription }: Show) => whyNoDescription !== "no text",
    },
  ];
  for (const { name, isThere } of parts) {
    if (shows.some(isThere)) continue;
    const finding = `None of the ${shows.length} shows has ${name}`;
    if (shows.length >= ENOUGH_SHOWS) {
      throw new Error(
        `${finding}. The source has probably renamed that part of its pages.`,
      );
    }
    log(finding);
  }
}

/** Sofia time, written as in a programme entry: "2027-01-10T11:00". */
function sofiaTime(moment: Date): string {
  // Sweden writes dates this way, with a space in the middle.
  const format = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Sofia",
    dateStyle: "short",
    timeStyle: "short",
  });
  return format.format(moment).replace(" ", "T");
}

function monthsFrom(time: string): Month[] {
  const [year, month] = time.split("-").map(Number);
  const months = [{ year, month }];
  while (months.length < MONTHS_READ) {
    months.push(monthAfter(months[months.length - 1]));
  }
  return months;
}

function monthAfter({ year, month }: Month): Month {
  return month === 12
    ? { year: year + 1, month: 1 }
    : { year, month: month + 1 };
}

function firstDayOf({ year, month }: Month): string {
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Not `import.meta.main`: Node.js 24.0 and 24.1 don't have it, and the job
// would then do nothing and report success.
const started = process.argv[1];
if (started && realpathSync(started) === fileURLToPath(import.meta.url)) {
  process.exitCode = await collect({
    env: process.env,
    openSource: ({ origins }) => createPageFetcher({ origins }),
    openStore: ({ projectRef, key }) =>
      storeIn(
        createClient(`https://${projectRef}.supabase.co`, key, {
          auth: { persistSession: false, autoRefreshToken: false },
        }),
      ),
    now: () => new Date(),
    print: console.log,
  });
}
