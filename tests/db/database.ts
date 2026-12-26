import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv, promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";

// The public address and key of the local database. An environment variable
// can replace the address, never the administrator queries below.
const example = parseEnv(
  readFileSync(new URL("../../.env.example", import.meta.url), "utf8"),
);
export const databaseUrl = process.env.SUPABASE_URL ?? example.SUPABASE_URL!;
export const publishableKey = example.SUPABASE_PUBLISHABLE_KEY!;

/** A client with a visitor's rights, as long as nobody signs in with it. */
export function visitorClient() {
  return createClient(databaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** A new temporary user. Call `remove` afterwards, also if `signIn` failed. */
export function temporaryUser() {
  const email = `db-test-${randomUUID()}@example.test`;
  return {
    async signIn() {
      const password = randomUUID();
      const job = await jobClient();
      const made = await job.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      const client = visitorClient();
      const { data, error } = await client.auth.signInWithPassword({
        email,
        password,
      });
      if (error || data.session?.user.role !== "authenticated") {
        throw new Error(
          `Couldn't sign in a test user: ${made.error?.message ?? error?.message}`,
        );
      }
      return client;
    },
    async remove() {
      await runSql(`delete from auth.users where email = '${email}'`);
    },
  };
}

/** Signs in as an organiser does: with a code, here without its email. */
export async function signInWithCode(email: string) {
  const job = await jobClient();
  const { data, error } = await job.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (error) throw new Error(`Couldn't get a code: ${error.message}`);
  const client = visitorClient();
  const verified = await client.auth.verifyOtp({
    email,
    token: data.properties.email_otp,
    type: "email",
  });
  if (verified.error) {
    throw new Error(`Couldn't sign in: ${verified.error.message}`);
  }
  return client;
}

const cli = fileURLToPath(
  new URL("../../node_modules/supabase/dist/supabase.js", import.meta.url),
);

// The local database's container, named after `project_id` in
// `supabase/config.jsonc`. So these queries can't reach any other database.
// Starting the Supabase CLI for each of them would take 20 times as long.
const CONTAINER = "supabase_db_kids-events-2026";

async function query(statement: string) {
  const run = promisify(execFile)("docker", [
    ...["exec", "-i", "-e", "PGCLIENTENCODING=UTF8", CONTAINER],
    ...["psql", "-U", "postgres", "-X", "-q", "-A", "-t"],
    ...["-v", "ON_ERROR_STOP=1", "-f", "-"],
  ]);
  run.child.stdin!.end(statement);
  return (await run).stdout;
}

/** Runs statements as administrator, all of them or none. */
export async function runSql(...statements: string[]) {
  await query(`do $sql$ begin ${statements.join("; ")}; end $sql$`);
}

/** Runs a block's statements, undoes them and returns what `outcome` gave. */
export async function runAndUndo(
  declarations: string,
  statements: string[],
  outcome: string,
) {
  try {
    await runSql(`declare ${declarations} begin ${statements.join("; ")};
      raise exception 'OUTCOME:%:OUTCOME', ${outcome}; end`);
  } catch (error) {
    const found = /OUTCOME:(\{.*?\}):OUTCOME/.exec(String(error));
    if (!found) throw error;
    return JSON.parse(found[1]) as unknown;
  }
  throw new Error("The block should have failed and undone everything.");
}

/** Reads rows as administrator, with a single `select`. */
export async function selectSql(statement: string) {
  const rows = `select coalesce(json_agg(result_row), '[]')
    from (${statement}) as result_row`;
  return JSON.parse(await query(rows)) as Record<
    string,
    unknown
  >[];
}

let jobKey: Promise<string> | undefined;

/** A client with the collection job's key, which each test file reads once. */
export async function jobClient() {
  jobKey ??= readJobKey();
  return createClient(databaseUrl, await jobKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function readJobKey() {
  const { stdout } = await promisify(execFile)(process.execPath, [
    cli,
    "status",
    "-o",
    "env",
  ]).catch(() => {
    // The original error can hold the output, and with it the key.
    throw new Error("Couldn't read the local secret key from the Supabase CLI");
  });
  const { SECRET_KEY } = parseEnv(stdout);
  if (!SECRET_KEY) {
    throw new Error("The Supabase CLI gave no SECRET_KEY");
  }
  return SECRET_KEY;
}
