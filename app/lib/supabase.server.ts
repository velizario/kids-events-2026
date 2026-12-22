import { env } from "cloudflare:workers";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Server-side client with the same rights as an anonymous visitor.
 * What it can read is decided by the row-level access rules in the database.
 */
export function createSupabaseClient() {
  return createClient<Database>(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
