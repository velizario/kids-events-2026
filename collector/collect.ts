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
import { reasonOf } from "./database-error.ts";
import { createPageFetcher, type FetchPage } from "./fetch-page.ts";
import { twoDigits } from "./page.ts";
import type {
  CollectedEvent,
  Log,
  Month,
  Reading,
  Source,
} from "./source.ts";
import { SOURCES } from "./sources.ts";

/** What a source has from `fromDay` until the day before `untilDay`. */
export type Collection = {
  source: string;
  fromDay: string;
  untilDay: string;
  events: CollectedEvent[];
  acceptFewer: boolean;
};

/** Whether the owner has the source switched on. */
export type Switch = (source: string) => Promise<boolean>;

/** Stores all of it or fails. Returns the numbers for the log. */
export type Store = (collection: Collection) => Promise<unknown>;

const REPOSITORY = fileURLToPath(new URL("..", import.meta.url));
const MONTHS_READ = 3;
/** A gateway may answer with a whole page instead of a message. */
const LONGEST_ERROR = 500;

/**
 * Returns the exit code: 0 when the collection was stored, or when the source is
 * switched off.
 */
export async function collect({
  env,
  openSource,
  openSwitch,
  openStore,
  now,
  print,
  sources = SOURCES,
  root = REPOSITORY,
}: {
  env: Environment;
  openSource: (source: Source) => FetchPage;
  openSwitch: (settings: Settings) => Switch;
  openStore: (settings: Settings) => Store;
  now: () => Date;
  print: (line: string) => void;
  sources?: Source[];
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

  const result = readSettings(env, sources);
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

  try {
    if (!(await openSwitch(settings)(source.name))) {
      log("The source is switched off. Nothing was read.", {
        source: source.name,
      });
      return 0;
    }
  } catch (error) {
    logFailure(
      "Failed: asking whether the source is switched on. Nothing has changed.",
      error,
    );
    return 1;
  }

  if (source.permittedOn === null) {
    log("Failed: checking the source's permission. Nothing has changed.", {
      error: `${source.record} says that the source hasn't given its permission yet. Switch the source off until it has.`,
    });
    return 1;
  }

  const startedAt = sofiaTime(now());
  const months = monthsFrom(startedAt);
  log("Started", { source: source.name, acceptFewer });

  let events: CollectedEvent[];
  try {
    events = await source.readEvents({
      read: readWith(openSource(source), log),
      months,
      startedAt,
      log,
    });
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

/** The switch in our database. */
export function switchIn(client: SupabaseClient, timeoutMs = 30_000): Switch {
  return async (source) => {
    const { data, error, status } = await client
      .rpc("source_is_enabled", { source })
      .abortSignal(AbortSignal.timeout(timeoutMs));
    if (error) throw new Error(reasonOf(error, status));
    if (typeof data !== "boolean") {
      throw new Error(`HTTP ${status}: not an answer to whether it is on`);
    }
    return data;
  };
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
    throw new Error(reasonOf(error, status));
  };
}

function readWith(fetchPage: FetchPage, log: Log): Reading["read"] {
  return async (url, reader) => {
    const html = await fetchPage(url);
    log("Page read", { url });
    try {
      return reader(html);
    } catch (error) {
      throw new Error(`${url}: ${messageOf(error)}`, { cause: error });
    }
  };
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
  return `${year}-${twoDigits(month)}-01`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function databaseOf({ projectRef, key }: Settings): SupabaseClient {
  return createClient(`https://${projectRef}.supabase.co`, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Not `import.meta.main`: Node.js 24.0 and 24.1 don't have it, and the job
// would then do nothing and report success.
const started = process.argv[1];
if (started && realpathSync(started) === fileURLToPath(import.meta.url)) {
  process.exitCode = await collect({
    env: process.env,
    openSource: ({ origins }) => createPageFetcher({ origins }),
    openSwitch: (settings) => switchIn(databaseOf(settings)),
    openStore: (settings) => storeIn(databaseOf(settings)),
    now: () => new Date(),
    print: console.log,
  });
}
