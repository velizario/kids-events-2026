import { isRouteErrorResponse } from "react-router";

import { NOTICE_ID } from "../domain/element-ids";
import type { SubmissionForm } from "../domain/submission";
import { readSubmissionForm } from "../domain/submission-fields";
import type {
  SubmissionNotice,
  SubmissionStep,
} from "../domain/submission-step";
import { texts } from "../texts/bg";
import { sendOrKeep } from "./send-or-keep";

/** The form as typed, with why the request didn't lead on. */
export function withNotice(
  form: SubmissionForm,
  notice: SubmissionNotice,
): SubmissionStep {
  return { name: "form", form, mistakes: null, notice, focusId: NOTICE_ID };
}

/**
 * Runs an action from the browser, so that a request without an answer, or one
 * that is too large, doesn't end on the error page: what was typed would be
 * lost.
 */
export async function keepWhatWasTyped(
  request: Request,
  serverAction: () => Promise<SubmissionStep>,
): Promise<SubmissionStep> {
  const keep = (notice: SubmissionNotice) => (typed: URLSearchParams) =>
    withNotice(readSubmissionForm(typed), notice);
  // Sending uses up the request.
  const sent = request.clone();
  try {
    return await sendOrKeep({ request, serverAction }, keep("noAnswer"));
  } catch (error) {
    if (!isRouteErrorResponse(error) || error.status !== 413) throw error;
    return keep("tooLarge")(new URLSearchParams(await sent.text()));
  }
}

/** The title of a page with these steps, whose own name is `name`. */
export function submissionPageTitle(
  name: string,
  step: SubmissionStep | undefined,
): string {
  const title = `${name} | ${texts.siteName}`;
  if (step?.name === "preview") return `${texts.previewTitle}: ${title}`;
  if (step?.mistakes) return `${texts.mistakesTitle}: ${title}`;
  return step?.notice ? `${texts.tryAgain}: ${title}` : title;
}
