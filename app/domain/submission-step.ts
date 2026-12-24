import type { SubmissionForm, SubmissionMistakes } from "./submission";
import type { EventPreview } from "./submission-preview";

/**
 * Why a request didn't lead on, although no field needs to be the cause. After
 * "noAnswer" and "notConfirmed" the event may have been stored all the same.
 */
export type SubmissionNotice =
  | "noAnswer"
  | "notConfirmed"
  /** Only a change needs an account. */
  | "signedOut"
  | "tooLarge"
  | "tooMany"
  | "trapFilled";

/** What the page for sending an event shows, with everything that was typed. */
export type SubmissionStep = {
  form: SubmissionForm;
  /** The ID of what is new on the page, which gets the focus. */
  focusId: string;
} & (
  | {
      name: "form";
      mistakes: SubmissionMistakes | null;
      notice: SubmissionNotice | null;
    }
  | {
      name: "preview";
      event: EventPreview;
      contactEmail: string;
      /** The moment the preview was made for, as ISO 8601. */
      asOf: string;
    }
);
