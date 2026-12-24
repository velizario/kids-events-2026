import { isRouteErrorResponse } from "react-router";

import { NOTICE_ID } from "../components/submission-field-ids";
import type { SubmissionForm } from "../domain/submission";
import { readSubmissionForm } from "../domain/submission-fields";
import type {
  SubmissionNotice,
  SubmissionStep,
} from "../domain/submission-step";
import { texts } from "../texts/bg";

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
  // Sending uses up the request.
  const sent = request.clone();
  try {
    return await serverAction();
  } catch (error) {
    const notice = noticeAbout(error);
    if (!notice) throw error;
    const fields = new URLSearchParams(await sent.text());
    return withNotice(readSubmissionForm(fields), notice);
  }
}

function noticeAbout(error: unknown): SubmissionNotice | null {
  if (isRouteErrorResponse(error) && error.status === 413) return "tooLarge";
  // What `fetch` throws without an answer. An error of the site is never one
  // online, because React Router hides what it was.
  return error instanceof TypeError ? "noAnswer" : null;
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
