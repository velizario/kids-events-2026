import type { Report } from "../domain/report";
import { logFailure } from "./log.server";
import { callDatabase } from "./supabase.server";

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
  const { data, failure } = await callDatabase((client) =>
    client.rpc("report_event", {
      site_key: siteKey,
      wanted_id: eventId,
      kind,
      // The generated types don't know that it may be null.
      message: message as string,
    }),
  );
  // An answer that isn't known is a failure too.
  const outcome = OUTCOMES.get(data);
  if (outcome) return outcome;
  logFailure(request, { event: "report_failed", code: failure?.code });
  return "failed";
}
