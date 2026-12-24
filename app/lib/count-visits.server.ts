import { waitUntil } from "cloudflare:workers";

import { emailSettings } from "./email-settings.server";
import { codeForLog, logEntry } from "./log.server";
import { createSupabaseClient, DATABASE_TIMEOUT_MS } from "./supabase.server";

/**
 * Adds one to today's total of each kind, after the current answer. A site
 * without email settings has no key for that and counts nothing.
 */
export function countAfterAnswer(kinds: ("visit" | "view" | "click")[]) {
  const settings = emailSettings();
  if (settings && kinds.length > 0) waitUntil(count(settings.siteKey, kinds));
}

async function count(site_key: string, kinds: string[]) {
  try {
    const { error } = await createSupabaseClient()
      .rpc("count_visits", { site_key, kinds })
      .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
    if (error) {
      logEntry({ event: "count_failed", code: codeForLog(error.code) });
    }
  } catch {
    logEntry({ event: "count_failed" });
  }
}
