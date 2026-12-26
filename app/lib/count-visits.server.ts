import { waitUntil } from "cloudflare:workers";

import { emailSettings } from "./email-settings.server";
import { logFailure } from "./log.server";
import { callDatabase } from "./supabase.server";

/**
 * Adds one to today's total of each kind, after the current answer. A site
 * without email settings has no key for that and counts nothing.
 */
export function countAfterAnswer(
  request: Request,
  kinds: ("visit" | "view" | "click")[],
) {
  const settings = emailSettings();
  if (settings && kinds.length > 0) {
    waitUntil(count(request, settings.siteKey, kinds));
  }
}

async function count(request: Request, site_key: string, kinds: string[]) {
  const { failure } = await callDatabase((client) =>
    client.rpc("count_visits", { site_key, kinds }),
  );
  if (failure) logFailure(request, { event: "count_failed", ...failure });
}
