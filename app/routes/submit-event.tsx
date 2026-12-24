import {
  data,
  isRouteErrorResponse,
  replace,
  useNavigation,
} from "react-router";

import {
  dateFieldId,
  FORM_HEADING_ID,
  MISTAKES_ID,
  NOTICE_ID,
  PREVIEW_HEADING_ID,
} from "../components/submission-field-ids";
import { SubmissionFormView } from "../components/submission-form";
import { SubmissionPreview } from "../components/submission-preview";
import {
  EMPTY_FORM,
  EMPTY_ROW,
  MAX_DATES,
  parseSubmission,
  type SubmissionForm,
  type SubmissionMistakes,
} from "../domain/submission";
import { readSubmissionForm } from "../domain/submission-fields";
import { previewOf } from "../domain/submission-preview";
import type {
  SubmissionNotice,
  SubmissionStep,
} from "../domain/submission-step";
import {
  organiserSession,
  withOrganiser,
} from "../lib/organiser-session.server";
import { PageAddress } from "../lib/page-address";
import { sendDueEmailsAfterAnswer } from "../lib/send-emails.server";
import { sendSubmission } from "../lib/send-submission.server";
import { readSubmissionRequest } from "../lib/submission-request.server";
import { useHasAccounts } from "../lib/use-has-accounts";
import { moveFocus, useSubmissionSteps } from "../lib/use-submission-steps";
import { texts } from "../texts/bg";
import type { Route } from "./+types/submit-event";

export { ErrorPage as ErrorBoundary } from "./error-page";

export const middleware: Route.MiddlewareFunction[] = [withOrganiser];

/** The address of the organiser who is signed in, if somebody is. */
export function loader({ context }: Route.LoaderArgs) {
  return { accountEmail: context.get(organiserSession).organiser?.email ?? null };
}

/** Asking again after each step could fail, and lose what was typed. */
export function shouldRevalidate() {
  return false;
}

const NOT_CACHED = { "Cache-Control": "no-store" };

/** Answers to a POST, also the refused ones, hold what a visitor typed. */
export function headers({ actionHeaders }: Route.HeadersArgs) {
  return actionHeaders;
}

export async function action({ request, context }: Route.ActionArgs) {
  const sent = await readSubmissionRequest(request);
  if (!sent) throw data(null, { status: 413, headers: NOT_CACHED });

  const { intent, isTrapFilled } = sent;
  const { organiser } = context.get(organiserSession);
  // Whatever the request says: the account's address is a proven one.
  const form = organiser
    ? { ...sent.form, contactEmail: organiser.email }
    : sent.form;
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
    default:
      if (isTrapFilled) return show(withNotice(form, "trapFilled"), 422);
      // What isn't known is a preview: it is only checked.
      return intent === "send" ? send(request, form) : preview(form);
  }
}

/**
 * In the browser, so that a request without an answer, or one that is too
 * large, doesn't end on the error page: what was typed would be lost.
 */
export async function clientAction({
  request,
  serverAction,
}: Route.ClientActionArgs): Promise<SubmissionStep> {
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

function withNotice(
  form: SubmissionForm,
  notice: SubmissionNotice,
): SubmissionStep {
  return { name: "form", form, mistakes: null, notice, focusId: NOTICE_ID };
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

async function send(request: Request, form: SubmissionForm) {
  const { submission, mistakes } = parseSubmission(form, new Date());
  if (mistakes) return show(withMistakes(form, mistakes), 422);

  switch (await sendSubmission(request, submission)) {
    case "received":
      sendDueEmailsAfterAnswer();
      // In the preview's place in the history, so Back shows an empty form.
      return replace("/submit-event/sent", {
        status: 303,
        headers: NOT_CACHED,
      });
    case "tooMany":
      return show(withNotice(form, "tooMany"), 429);
    case "failed":
      return show(withNotice(form, "notConfirmed"), 503);
  }
}

function preview(form: SubmissionForm) {
  const now = new Date();
  const { submission, mistakes } = parseSubmission(form, now);
  if (mistakes) return show(withMistakes(form, mistakes), 422);
  return show({
    name: "preview",
    form,
    event: previewOf(submission),
    contactEmail: submission.contact_email,
    asOf: now.toISOString(),
    focusId: PREVIEW_HEADING_ID,
  });
}

function pageTitle(step: SubmissionStep | undefined): string {
  const title = `${texts.submitTitle} | ${texts.siteName}`;
  if (step?.name === "preview") return `${texts.previewTitle}: ${title}`;
  if (step?.mistakes) return `${texts.mistakesTitle}: ${title}`;
  return step?.notice ? `${texts.tryAgain}: ${title}` : title;
}

export default function SubmitEvent({
  loaderData: { accountEmail },
  actionData,
}: Route.ComponentProps) {
  const { step, returnToForm, historyState } = useSubmissionSteps(actionData);
  const waiting = useNavigation().state !== "idle";
  const hasAccounts = useHasAccounts();

  return (
    <>
      <title>{pageTitle(step)}</title>
      <PageAddress path="/submit-event" />
      {step?.name === "preview" ? (
        <SubmissionPreview
          {...step}
          historyState={historyState}
          waiting={waiting}
          onChangeDetails={returnToForm}
        />
      ) : (
        <SubmissionFormView
          form={step?.form ?? EMPTY_FORM}
          accountEmail={accountEmail}
          hasAccounts={hasAccounts}
          mistakes={step?.mistakes ?? null}
          notice={step?.notice ?? null}
          focusId={step?.focusId ?? null}
          historyState={historyState}
          waiting={waiting}
          onGoToField={moveFocus}
        />
      )}
    </>
  );
}
