import type { EventDetails } from "./event-details";
import { clean, textMistake, VISIBLE } from "./submission";

/** What the admin can decide on a sent event. */
export type Verdict = "approved" | "refused";

/** What became of it; the sender can take it back while it waits. */
export type Decision = Verdict | "withdrawn";

/** The most characters of a reason, counted as those of a sent event. */
export const REASON_LIMIT = 500;

/** `unreadable` is a character that the database can't store. */
export type ReasonMistake = "tooLong" | "unreadable";

/** A sent event as the admin sees it, with all its dates. */
export type EventReview = {
  event: EventDetails;
  /** The sender's, which is never public. */
  contactEmail: string;
  /** Null while the event waits. */
  decision: Decision | null;
  /** The administrator can hide an event after it was approved. */
  isPublished: boolean;
  refusalReason: string | null;
  /** No date is left, so the event can only be refused. */
  isOver: boolean;
  /** Null if it is an event of its own, not a change of one. */
  changes: {
    /** The event as it is now, at the address that stays. */
    event: EventDetails;
    /** The administrator can have hidden it. */
    isPublished: boolean;
  } | null;
};

/**
 * Why a decision didn't lead on. After "noAnswer" and "notConfirmed" it may
 * have been stored all the same.
 */
export type ReviewNotice = "noAnswer" | "notConfirmed" | "over";

/** What the page adds after a decision that wasn't made. */
export type ReviewAnswer = {
  /** As typed. */
  reason: string;
  mistake: ReasonMistake | null;
  notice: ReviewNotice | null;
};

/**
 * A reason as it is sent to the database, where "" is none, or what is wrong
 * with it. `decide_submission()` checks its length again.
 */
export function parseReason(
  typed: string,
): { reason: string; mistake: null } | { reason: null; mistake: ReasonMistake } {
  const reason = clean(typed);
  const mistake = textMistake(reason, REASON_LIMIT);
  if (mistake) return { reason: null, mistake };
  return { reason: VISIBLE.test(reason) ? reason : "", mistake: null };
}
