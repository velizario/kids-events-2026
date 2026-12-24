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

  // A site that never sent an email probably has no settings for it. Nobody
  // expects its emails then, but only this tells the owner about the events.
  if (!row.any_email_sent) {
    if (row.events_waiting === 0) return [];
    return [
      `Sent events waiting for your decision for more than 6 hours: ${row.events_waiting}. The site has sent no email about them. What to do: "Decide in Supabase" in docs/deployment.md.`,
    ];
  }
  if (row.emails_waiting === 0) return [];
  return [
    `Emails waiting for more than 6 hours: ${row.emails_waiting}. What to do: "Read a red daily check" in docs/deployment.md.`,
  ];
}

type Waiting = {
  emails_waiting: number;
  events_waiting: number;
  any_email_sent: boolean;
};

function isWaiting(row: unknown): row is Waiting {
  const given = row as Partial<Waiting> | null | undefined;
  return (
    typeof given?.emails_waiting === "number" &&
    typeof given.events_waiting === "number" &&
    typeof given.any_email_sent === "boolean"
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
