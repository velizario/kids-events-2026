import { env } from "cloudflare:workers";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { codeForLog } from "./log.server";

/** How long a visitor waits for the database before we report a failure. */
export const DATABASE_TIMEOUT_MS = 3_000;

/**
 * Server-side client with the same rights as an anonymous visitor.
 * What it can read is decided by the row-level access rules in the database.
 */
export function createSupabaseClient() {
  return createClient<Database>(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** What is needed of a call to a database function. */
type Call<T> = {
  setHeader(name: string, value: string): Call<T>;
  abortSignal(signal: AbortSignal): PromiseLike<{
    data: T | null;
    error: { code: string } | null;
  }>;
};

/** Makes such a call with a client. */
export type DatabaseCall<T> = (
  client: ReturnType<typeof createSupabaseClient>,
) => Call<T>;

/**
 * Calls a database function, as who is signed in if there is an `accessToken`.
 * Without a `signal` the call has a time limit of its own. Never throws, and
 * logs nothing: whoever calls does that. A failure holds only what is safe to
 * log.
 *
 * The list, an event's page, the health check and sending an event call the
 * client themselves: they log the database's message too. It isn't given here,
 * because elsewhere it could hold what somebody typed.
 */
export async function callDatabase<T>(
  run: DatabaseCall<T>,
  {
    accessToken,
    signal = AbortSignal.timeout(DATABASE_TIMEOUT_MS),
  }: { accessToken?: string; signal?: AbortSignal } = {},
): Promise<
  | { data: T; failure: null }
  | { data: null; failure: { code: string | undefined } }
> {
  let code: string | undefined;
  try {
    const call = run(createSupabaseClient());
    if (accessToken !== undefined) {
      call.setHeader("Authorization", `Bearer ${accessToken}`);
    }
    const { data, error } = await call.abortSignal(signal);
    if (!error) return { data: data as T, failure: null };
    code = codeForLog(error.code);
  } catch {
    // Not the exception's text: nobody knows what it holds.
  }
  return { data: null, failure: { code } };
}
