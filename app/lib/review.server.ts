import type { Decision, EventReview, Verdict } from "../domain/review";
import { type DetailsRow, toDetails } from "./event-details.server";
import { codeForLog, logFailure } from "./log.server";
import { createSupabaseClient } from "./supabase.server";

/** What `submission_for_review()` gives; the generated types only say JSON. */
type ReviewRow = DetailsRow & {
  contact_email: string;
  decision: Decision | null;
  refusal_reason: string | null;
  is_over: boolean;
  is_published: boolean;
  changes: (DetailsRow & { is_published: boolean }) | null;
};

type LoadedReview =
  | { status: "found"; review: EventReview }
  | { status: "notFound" }
  | { status: "failed" };

type Outcome = "decided" | "alreadyDecided" | "over" | "notFound" | "failed";

/** What `decide_submission()` answers. */
const OUTCOMES = new Map<unknown, Outcome>([
  ["decided", "decided"],
  ["already_approved", "alreadyDecided"],
  ["already_refused", "alreadyDecided"],
  ["already_withdrawn", "alreadyDecided"],
  ["over", "over"],
  ["not_found", "notFound"],
]);

/**
 * A sent event for the admin, whose link was checked before. The cause of
 * "failed" is already logged.
 */
export async function loadReview(
  request: Request,
  siteKey: string,
  eventId: string,
  signal: AbortSignal,
): Promise<LoadedReview> {
  let code: string | undefined;
  try {
    const { data, error } = await createSupabaseClient()
      .rpc("submission_for_review", { site_key: siteKey, wanted_id: eventId })
      .abortSignal(signal);
    if (!error) {
      return data === null
        ? { status: "notFound" }
        : { status: "found", review: toReview(data as unknown as ReviewRow) };
    }
    code = codeForLog(error.code);
  } catch {
    // Not the exception's text: nobody knows what it holds.
  }
  logFailure(request, { event: "review_not_loaded", code });
  return { status: "failed" };
}

/**
 * Decides on a sent event for the admin, whose link was checked before. After
 * "failed", whose cause is already logged, the decision may have been stored
 * all the same: only the answer may be missing. Trying again is safe.
 */
export async function decide(
  request: Request,
  siteKey: string,
  eventId: string,
  { verdict, reason }: { verdict: Verdict; reason: string },
  signal: AbortSignal,
): Promise<Outcome> {
  let code: string | undefined;
  try {
    const { data, error } = await createSupabaseClient()
      .rpc("decide_submission", {
        site_key: siteKey,
        wanted_id: eventId,
        verdict,
        reason,
      })
      .abortSignal(signal);
    const outcome = error ? undefined : OUTCOMES.get(data);
    if (outcome) return outcome;
    // An error's message could repeat the reason.
    code = codeForLog(error?.code);
  } catch {
    // As above.
  }
  logFailure(request, { event: "decision_failed", code });
  return "failed";
}

function toReview(row: ReviewRow): EventReview {
  return {
    event: toDetails(row),
    contactEmail: row.contact_email,
    decision: row.decision,
    isPublished: row.is_published,
    refusalReason: row.refusal_reason,
    isOver: row.is_over,
    changes: row.changes && {
      event: toDetails(row.changes),
      isPublished: row.changes.is_published,
    },
  };
}
