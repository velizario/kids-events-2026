import type { PostgrestError } from "@supabase/supabase-js";

import type {
  EventState,
  LastChange,
  MyEvent,
  MyEventDetails,
  MyEventStep,
} from "../domain/my-event";
import type { Submission } from "../domain/submission";
import { type DetailsRow, toDetails } from "./event-details.server";
import { codeForLog, logFailure } from "./log.server";
import type { Organiser } from "./organiser-session.server";
import { createSupabaseClient, DATABASE_TIMEOUT_MS } from "./supabase.server";

/**
 * What the database says to someone who isn't signed in as an organiser, also
 * because the session ended elsewhere, and to a token that isn't valid.
 */
const SIGNED_OUT = ["42501", "PGRST301", "PGRST302", "PGRST303"];

export const isSignedOut = (code: string) => SIGNED_OUT.includes(code);

type Client = ReturnType<typeof createSupabaseClient>;

/** What is needed of a call to a database function. */
type Call = {
  setHeader(name: string, value: string): Call;
  abortSignal(signal: AbortSignal): PromiseLike<{
    data: unknown;
    error: PostgrestError | null;
  }>;
};

/**
 * Asks the database as the organiser. The cause of "failed" is already logged
 * as `event`. After it a change may have happened all the same: only the answer
 * may be missing.
 */
async function askAsOrganiser(
  request: Request,
  organiser: Organiser,
  event: string,
  run: (client: Client) => Call,
): Promise<{ data: unknown } | "signedOut" | "failed"> {
  let code: string | undefined;
  try {
    const { data, error } = await run(createSupabaseClient())
      .setHeader("Authorization", `Bearer ${organiser.accessToken}`)
      .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
    if (!error) return { data };
    if (isSignedOut(error.code)) return "signedOut";
    code = codeForLog(error.code);
  } catch {
    // Not the exception's text: nobody knows what it holds.
  }
  logFailure(request, { event, code });
  return "failed";
}

/** What the functions really return; the generated types know no nulls. */
type ChangeRow = {
  change_state: LastChange["changeState"];
  change_refusal_reason: string | null;
};
type MyEventRow = ChangeRow & {
  event_id: string;
  title: string;
  category: MyEvent["category"];
  state: EventState;
  refusal_reason: string | null;
  starts_at: string | null;
};
type MyEventDetailsRow = ChangeRow & {
  event: DetailsRow;
  state: EventState;
  refusal_reason: string | null;
};

/** The events that were sent from the organiser's address. */
export async function loadMyEvents(
  request: Request,
  organiser: Organiser,
): Promise<MyEvent[] | "signedOut" | "failed"> {
  const answer = await askAsOrganiser(
    request,
    organiser,
    "my_events_not_loaded",
    (client) => client.rpc("my_events"),
  );
  return typeof answer === "string"
    ? answer
    : (answer.data as MyEventRow[]).map(toMyEvent);
}

/** One of them, with everything that is public about it. */
export async function loadMyEvent(
  request: Request,
  organiser: Organiser,
  eventId: string,
): Promise<MyEventDetails | "notFound" | "signedOut" | "failed"> {
  const answer = await askAsOrganiser(
    request,
    organiser,
    "my_event_not_loaded",
    (client) => client.rpc("my_event", { wanted_id: eventId }),
  );
  if (typeof answer === "string") return answer;
  const row = answer.data as MyEventDetailsRow | null;
  if (!row) return "notFound";
  return {
    event: toDetails(row.event),
    state: row.state,
    refusalReason: row.refusal_reason,
    ...toLastChange(row),
  };
}

/** What `manage_my_event()` answers. */
const STEP_OUTCOMES = new Map<unknown, "done" | "notPossible" | "notFound">([
  ["done", "done"],
  ["not_possible", "notPossible"],
  ["not_found", "notFound"],
]);

/** Cancels, brings back or withdraws one's own event. */
export async function manageMyEvent(
  request: Request,
  organiser: Organiser,
  eventId: string,
  step: MyEventStep,
): Promise<"done" | "notPossible" | "notFound" | "signedOut" | "failed"> {
  const answer = await askAsOrganiser(
    request,
    organiser,
    "my_event_step_failed",
    (client) => client.rpc("manage_my_event", { wanted_id: eventId, step }),
  );
  return typeof answer === "string"
    ? answer
    : (STEP_OUTCOMES.get(answer.data) ?? "failed");
}

/** What `change_my_event()` answers. A repeat is as good as the first time. */
const CHANGE_OUTCOMES = new Map<
  unknown,
  "received" | "tooMany" | "changeWaits" | "notPossible" | "notFound"
>([
  ["stored", "received"],
  ["repeated", "received"],
  ["too_many", "tooMany"],
  ["change_waits", "changeWaits"],
  ["not_possible", "notPossible"],
  ["not_found", "notFound"],
]);

/** Sends a change of one's own event for approval. Sending again is safe. */
export async function changeMyEvent(
  request: Request,
  organiser: Organiser,
  eventId: string,
  submission: Submission,
) {
  const answer = await askAsOrganiser(
    request,
    organiser,
    "my_event_change_failed",
    (client) =>
      client.rpc("change_my_event", { wanted_id: eventId, submission }),
  );
  return typeof answer === "string"
    ? answer
    : (CHANGE_OUTCOMES.get(answer.data) ?? "failed");
}

/** Deletes the account and what isn't published. Trying again is safe. */
export async function deleteAccount(
  request: Request,
  organiser: Organiser,
): Promise<"deleted" | "signedOut" | "failed"> {
  const answer = await askAsOrganiser(
    request,
    organiser,
    "account_not_deleted",
    (client) => client.rpc("delete_my_account"),
  );
  return typeof answer === "string" ? answer : "deleted";
}

function toLastChange(row: ChangeRow): LastChange {
  return {
    changeState: row.change_state,
    changeRefusalReason: row.change_refusal_reason,
  };
}

function toMyEvent(row: MyEventRow): MyEvent {
  return {
    eventId: row.event_id,
    title: row.title,
    category: row.category,
    state: row.state,
    refusalReason: row.refusal_reason,
    startsAt: row.starts_at,
    ...toLastChange(row),
  };
}
