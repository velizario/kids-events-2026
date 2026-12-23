import type { Submission } from "../domain/submission";
import { logFailure } from "./log.server";
import { createSupabaseClient, DATABASE_TIMEOUT_MS } from "./supabase.server";

type Outcome = "received" | "tooMany" | "failed";

/** What `submit_event()` answers. A repeat is as good as the first time. */
const OUTCOMES = new Map<unknown, Outcome>([
  ["stored", "received"],
  ["repeated", "received"],
  ["too_many", "tooMany"],
]);

/** What `submit_event()` raises when it refuses the details. */
const REFUSED = "22023";

/**
 * Sends an event for approval, for answering `request`. After "failed", whose
 * cause is already logged, the event may have been stored all the same: only
 * the answer may be missing. Sending it again is safe.
 */
export async function sendSubmission(
  request: Request,
  submission: Submission,
): Promise<Outcome> {
  try {
    // The time limit also covers reading the answer.
    const { data, error, status } = await createSupabaseClient()
      .rpc("submit_event", { submission })
      .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
    const outcome = error ? undefined : OUTCOMES.get(data);
    if (outcome) return outcome;

    logFailure(request, {
      event: "submission_failed",
      ...safeCauseOf(error, status),
    });
  } catch {
    // Not the exception's text: nobody knows what it holds.
    logFailure(request, {
      event: "submission_failed",
      code: undefined,
      reason:
        "the database can't be called, maybe a setting is missing or wrong",
    });
  }
  return "failed";
}

/**
 * What the log may say. Postgres and anything between it and the site can
 * repeat what was sent in any part of an error, so only two kinds of message
 * are used: those of `submit_event()`, which never hold it, and those about a
 * request without a complete answer, which has status 0.
 */
function safeCauseOf(
  error: { code?: unknown; message: string } | null,
  status: number,
) {
  const code = typeof error?.code === "string" ? error.code : "";
  return {
    code: /^[0-9A-Z]{5,8}$/.test(code) ? code : undefined,
    reason:
      error && (status === 0 || code === REFUSED)
        ? error.message
        : `unexpected answer with status ${status}`,
  };
}
