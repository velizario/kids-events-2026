import type { EventState, MyEvent } from "../domain/my-event";
import { codeForLog, logFailure } from "./log.server";
import type { Organiser } from "./organiser-session.server";
import { createSupabaseClient, DATABASE_TIMEOUT_MS } from "./supabase.server";

/**
 * What the database says to someone who isn't signed in as an organiser, also
 * because the session ended elsewhere, and to a token that isn't valid.
 */
const SIGNED_OUT = ["42501", "PGRST301", "PGRST302", "PGRST303"];

export const isSignedOut = (code: string) => SIGNED_OUT.includes(code);

/** What the function really returns; the generated types know no nulls. */
type MyEventRow = {
  event_id: string;
  title: string;
  state: EventState;
  refusal_reason: string | null;
  starts_at: string | null;
};

/**
 * The events that were sent from the organiser's address. The cause of "failed"
 * is already logged.
 */
export async function loadMyEvents(
  request: Request,
  organiser: Organiser,
): Promise<MyEvent[] | "signedOut" | "failed"> {
  let code: string | undefined;
  try {
    const { data, error } = await createSupabaseClient()
      .rpc("my_events")
      .setHeader("Authorization", `Bearer ${organiser.accessToken}`)
      .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
    if (!error) return (data as unknown as MyEventRow[]).map(toMyEvent);
    if (isSignedOut(error.code)) return "signedOut";
    code = codeForLog(error.code);
  } catch {
    // Not the exception's text: nobody knows what it holds.
  }
  logFailure(request, { event: "my_events_not_loaded", code });
  return "failed";
}

/**
 * Deletes the account and what isn't published. After "failed", whose cause is
 * already logged, it may have happened all the same: only the answer may be
 * missing. Trying again is safe.
 */
export async function deleteAccount(
  request: Request,
  organiser: Organiser,
): Promise<"deleted" | "signedOut" | "failed"> {
  let code: string | undefined;
  try {
    const { error } = await createSupabaseClient()
      .rpc("delete_my_account")
      .setHeader("Authorization", `Bearer ${organiser.accessToken}`)
      .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
    if (!error) return "deleted";
    if (isSignedOut(error.code)) return "signedOut";
    code = codeForLog(error.code);
  } catch {
    // As above.
  }
  logFailure(request, { event: "account_not_deleted", code });
  return "failed";
}

function toMyEvent(row: MyEventRow): MyEvent {
  return {
    eventId: row.event_id,
    title: row.title,
    state: row.state,
    refusalReason: row.refusal_reason,
    startsAt: row.starts_at,
  };
}
