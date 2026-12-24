import { clean, textMistake, VISIBLE } from "./submission";

/** What can be wrong with a listing. */
export const REPORT_KINDS = [
  "time",
  "place",
  "price",
  "cancelled",
  "other",
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** The most characters of a text, counted as those of a sent event. */
export const MESSAGE_LIMIT = 500;

/** As typed. */
export type ReportForm = { kind: string; message: string };
export const EMPTY_REPORT: ReportForm = { kind: "", message: "" };

export type ReportMistakes = {
  kind?: "missing";
  /** `unreadable` is a character that the database can't store. */
  message?: "tooLong" | "unreadable";
};

/**
 * Why a report didn't lead on. After "noAnswer" and "notConfirmed" it may have
 * been stored all the same, and sending it again is safe.
 */
export type ReportNotice =
  | "noAnswer"
  | "notConfirmed"
  | "tooMany"
  | "tooLarge"
  | "trapFilled";

export type Report = { kind: ReportKind; message: string | null };

/** A report as it is sent to the database, or what is wrong with it. */
export function parseReport(
  form: ReportForm,
): { report: Report } | { mistakes: ReportMistakes } {
  const kind = REPORT_KINDS.find((one) => one === form.kind);
  const message = clean(form.message);
  const mistake = textMistake(message, MESSAGE_LIMIT);
  if (!kind || mistake) {
    return {
      mistakes: {
        ...(!kind && { kind: "missing" }),
        ...(mistake && { message: mistake }),
      },
    };
  }
  return { report: { kind, message: VISIBLE.test(message) ? message : null } };
}
