// Looks every day for what the site can't tell the owner itself, such as emails
// that are stuck: `node scripts/daily-checks.ts`, for the pipeline only. When it
// fails, GitHub emails the owner. It changes nothing.
import { randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import {
  type DatabaseAccess,
  readDatabaseAccess,
} from "../collector/collection-settings.ts";
import { reasonOf } from "../collector/database-error.ts";
import type { Environment } from "./deployment-settings.ts";

export type Check = {
  /** For the log. */
  name: string;
  /** Finds what is wrong. Each problem says what to do, and names nobody. */
  find: (database: SupabaseClient, timeoutMs: number) => Promise<string[]>;
};

/** A new check is added here. All of them run, whatever the others find. */
const CHECKS: Check[] = [
  { name: "emails about sent events", find: findStuckEmails },
  { name: "sources that are quiet", find: findQuietSources },
];

/** A gateway may answer with a whole page instead of a message. */
const LONGEST_ERROR = 500;

/** Returns the exit code: 0 when every check ran and found nothing. */
export async function runDailyChecks({
  env,
  openDatabase,
  print,
  checks = CHECKS,
  timeoutMs = 30_000,
}: {
  env: Environment;
  openDatabase: (access: DatabaseAccess) => SupabaseClient;
  print: (line: string) => void;
  checks?: Check[];
  timeoutMs?: number;
}): Promise<0 | 1> {
  const run = randomUUID();
  const { access, problems } = readDatabaseAccess(env);
  if (problems.length > 0) {
    const message = "Failed: checking the settings.";
    print(JSON.stringify({ run, message, problems }));
    return 1;
  }
  const withoutSecrets = (text: string) =>
    [access.key, access.projectRef].reduce(
      (hidden, secret) => hidden.replaceAll(secret, "***"),
      text,
    );
  const log = (message: string, details?: Record<string, unknown>) =>
    print(withoutSecrets(JSON.stringify({ run, message, ...details })));

  const database = openDatabase(access);
  let exitCode: 0 | 1 = 0;
  for (const { name, find } of checks) {
    try {
      const found = await find(database, timeoutMs);
      if (found.length === 0) {
        log(`Passed: ${name}`);
        continue;
      }
      log(`Failed: ${name}`, { problems: found });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      // Cut after hiding: half a secret wouldn't be found any more.
      log(`Failed: ${name}`, {
        error: withoutSecrets(reason).slice(0, LONGEST_ERROR),
      });
    }
    exitCode = 1;
  }
  return exitCode;
}

async function findStuckEmails(
  database: SupabaseClient,
  timeoutMs: number,
): Promise<string[]> {
  const { data, error, status } = await database
    .rpc("waiting_too_long")
    .abortSignal(AbortSignal.timeout(timeoutMs));
  if (error) throw new Error(reasonOf(error, status));

  const row: unknown = Array.isArray(data) ? data[0] : null;
  if (!isWaiting(row)) {
    throw new Error(`HTTP ${status}: no numbers of what is waiting`);
  }

  // A deployment stores the site's key together with the email settings. Without
  // them nobody expects emails, but only this tells the owner about the events.
  if (!row.has_site_key) {
    if (row.events_waiting === 0) return [];
    return [
      `Sent events waiting for your decision for more than 6 hours: ${row.events_waiting}. The site has no email settings. What to do: "Decide in Supabase" in docs/deployment.md.`,
    ];
  }
  if (row.emails_waiting === 0) return [];
  return [
    `Emails waiting for more than 6 hours: ${row.emails_waiting}. What to do: "Read a red daily check" in docs/deployment.md.`,
  ];
}

/**
 * Finds the sources that nobody collected for more than 36 hours. The site also
 * sends emails about them, but only if it has email settings and works.
 */
async function findQuietSources(
  database: SupabaseClient,
  timeoutMs: number,
): Promise<string[]> {
  const { data, error, status } = await database
    .rpc("quiet_sources")
    .abortSignal(AbortSignal.timeout(timeoutMs));
  if (error) throw new Error(reasonOf(error, status));
  if (!Array.isArray(data) || !data.every(isQuietSource)) {
    throw new Error(`HTTP ${status}: no list of quiet sources`);
  }

  return data.map(({ source, last_success_at }) => {
    const state =
      last_success_at === null
        ? "is switched on but was never collected"
        : `was last collected at ${new Date(last_success_at).toISOString().slice(0, 16)}Z`;
    return `${source} ${state}. What to do: "A source is quiet" in docs/deployment.md.`;
  });
}

type QuietSource = { source: string; last_success_at: string | null };

function isQuietSource(row: unknown): row is QuietSource {
  const given = row as Partial<QuietSource> | null;
  return (
    typeof given?.source === "string" &&
    (given.last_success_at === null ||
      (typeof given.last_success_at === "string" &&
        !Number.isNaN(Date.parse(given.last_success_at))))
  );
}

type Waiting = {
  emails_waiting: number;
  events_waiting: number;
  has_site_key: boolean;
};

function isWaiting(row: unknown): row is Waiting {
  const given = row as Partial<Waiting> | null | undefined;
  return (
    typeof given?.emails_waiting === "number" &&
    typeof given.events_waiting === "number" &&
    typeof given.has_site_key === "boolean"
  );
}

// Not `import.meta.main`: Node.js 24.0 and 24.1 don't have it, and the script
// would then do nothing and report success.
const started = process.argv[1];
if (started && realpathSync(started) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runDailyChecks({
    env: process.env,
    openDatabase: ({ projectRef, key }) =>
      createClient(`https://${projectRef}.supabase.co`, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    print: console.log,
  });
}
