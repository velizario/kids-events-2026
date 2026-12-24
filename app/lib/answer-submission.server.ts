import { data, replace } from "react-router";

import {
  dateFieldId,
  FORM_HEADING_ID,
  MISTAKES_ID,
  PREVIEW_HEADING_ID,
} from "../components/submission-field-ids";
import {
  EMPTY_ROW,
  MAX_DATES,
  parseSubmission,
  type Submission,
  type SubmissionForm,
  type SubmissionMistakes,
} from "../domain/submission";
import { previewOf } from "../domain/submission-preview";
import type {
  SubmissionNotice,
  SubmissionStep,
} from "../domain/submission-step";
import type { SubmissionRequest } from "./submission-request.server";
import { withNotice } from "./submission-steps";

const NOT_CACHED = { "Cache-Control": "no-store" };

/** With which status each notice is answered. */
const STATUSES: Record<SubmissionNotice, number> = {
  noAnswer: 503,
  notConfirmed: 503,
  signedOut: 401,
  changeWaits: 409,
  notChangeable: 409,
  tooLarge: 413,
  tooMany: 429,
  trapFilled: 422,
};

/** Why sending didn't work, or the address of the page that follows. */
export type Sent = { notice: SubmissionNotice } | { goTo: string };

/** One step of the form: another date, the preview, back, or sending it. */
export async function answerSubmission(
  { intent, isTrapFilled, form }: SubmissionRequest,
  send: (submission: Submission) => Promise<Sent>,
) {
  switch (intent) {
    case "add-date":
      return show(withAnotherDate(form));
    case "edit":
      return show({
        name: "form",
        form,
        mistakes: null,
        notice: null,
        focusId: FORM_HEADING_ID,
      });
  }
  if (isTrapFilled) return showNotice(form, "trapFilled");

  const now = new Date();
  const { submission, mistakes } = parseSubmission(form, now);
  if (mistakes) return show(withMistakes(form, mistakes), 422);
  // What isn't known is a preview: it is only checked.
  if (intent !== "send") {
    return show({
      name: "preview",
      form,
      event: previewOf(submission),
      contactEmail: submission.contact_email,
      asOf: now.toISOString(),
      focusId: PREVIEW_HEADING_ID,
    });
  }
  const sent = await send(submission);
  if ("notice" in sent) return showNotice(form, sent.notice);
  // In the preview's place in the history, so Back shows an empty form.
  return replace(sent.goTo, { status: 303, headers: NOT_CACHED });
}

/** What was typed, with why nothing came of it. */
export function showNotice(form: SubmissionForm, notice: SubmissionNotice) {
  return show(withNotice(form, notice), STATUSES[notice]);
}

export function tooLarge() {
  return data(null, { status: 413, headers: NOT_CACHED });
}

function show(step: SubmissionStep, status = 200) {
  return data(step, { status, headers: NOT_CACHED });
}

function withAnotherDate(form: SubmissionForm): SubmissionStep {
  const dates =
    form.dates.length < MAX_DATES ? [...form.dates, EMPTY_ROW] : form.dates;
  return {
    name: "form",
    form: { ...form, dates },
    mistakes: null,
    notice: null,
    focusId: dateFieldId(dates.length - 1, "day"),
  };
}

function withMistakes(
  form: SubmissionForm,
  mistakes: SubmissionMistakes,
): SubmissionStep {
  return { name: "form", form, mistakes, notice: null, focusId: MISTAKES_ID };
}
