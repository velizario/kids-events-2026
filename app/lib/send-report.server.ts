import type { Report } from "../domain/report";
import { codeForLog, logFailure } from "./log.server";
import { createSupabaseClient, DATABASE_TIMEOUT_MS } from "./supabase.server";

type Outcome = "received" | "notFound" | "tooMany" | "failed";

/** What `report_event()` answers. */
const OUTCOMES = new Map<unknown, Outcome>([
  ["stored", "received"],
  ["not_found", "notFound"],
  ["too_many", "tooMany"],
]);

/**
 * Stores what a visitor reported, for answering `request`. After "failed",
 * whose cause is already logged, it may have been stored all the same; sending
 * it again is safe.
 */
export async function sendReport(
  request: Request,
  siteKey: string,
  eventId: string,
  { kind, message }: Report,
): Promise<Outcome> {
  let code: string | undefined;
  try {
    const { data, error } = await createSupabaseClient()
      .rpc("report_event", {
        site_key: siteKey,
        wanted_id: eventId,
        kind,
        // The generated types don't know that it may be null.
        message: message as string,
      })
      .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
    const outcome = error ? undefined : OUTCOMES.get(data);
    if (outcome) return outcome;
    code = codeForLog(error?.code);
  } catch {
    // Not the exception's text: nobody knows what it holds.
  }
  logFailure(request, { event: "report_failed", code });
  return "failed";
}
