import { useNavigation } from "react-router";

import { SubmissionFormView } from "../components/submission-form";
import { SubmissionPreview } from "../components/submission-preview";
import { EMPTY_FORM } from "../domain/submission";
import {
  answerSubmission,
  type Sent,
  tooLarge,
} from "../lib/answer-submission.server";
import {
  organiserSession,
  withOrganiser,
} from "../lib/organiser-session.server";
import { PageAddress } from "../lib/page-address";
import { sendDueEmailsAfterAnswer } from "../lib/send-emails.server";
import { sendSubmission } from "../lib/send-submission.server";
import { readSubmissionRequest } from "../lib/submission-request.server";
import { keepWhatWasTyped, submissionPageTitle } from "../lib/submission-steps";
import { useFreeTick } from "../lib/use-free-tick";
import { useHasAccounts } from "../lib/use-has-accounts";
import { moveFocus, useSubmissionSteps } from "../lib/use-submission-steps";
import { useWrittenKind } from "../lib/use-written-kind";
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

/** Answers to a POST, also the refused ones, hold what a visitor typed. */
export function headers({ actionHeaders }: Route.HeadersArgs) {
  return actionHeaders;
}

export async function action({ request, context }: Route.ActionArgs) {
  const sent = await readSubmissionRequest(request);
  if (!sent) throw tooLarge();

  const { organiser } = context.get(organiserSession);
  // Whatever the request says: the account's address is a proven one.
  const form = organiser
    ? { ...sent.form, contactEmail: organiser.email }
    : sent.form;
  return answerSubmission(
    { ...sent, form },
    async (submission): Promise<Sent> => {
      switch (await sendSubmission(request, submission)) {
        case "received":
          sendDueEmailsAfterAnswer();
          return { goTo: "/submit-event/sent" };
        case "tooMany":
          return { notice: "tooMany" };
        case "failed":
          return { notice: "notConfirmed" };
      }
    },
  );
}

export function clientAction({
  request,
  serverAction,
}: Route.ClientActionArgs) {
  return keepWhatWasTyped(request, serverAction);
}

export default function SubmitEvent({
  loaderData: { accountEmail },
  actionData,
}: Route.ComponentProps) {
  const { step, returnToForm, historyState } = useSubmissionSteps(actionData);
  const writtenKind = useWrittenKind();
  const freeTick = useFreeTick();
  const waiting = useNavigation().state !== "idle";
  const hasAccounts = useHasAccounts();

  return (
    <>
      <title>{submissionPageTitle(texts.submitTitle, step)}</title>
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
          heading={texts.submitTitle}
          intro={texts.submitIntro}
          form={step?.form ?? EMPTY_FORM}
          accountEmail={accountEmail}
          hasAccounts={hasAccounts}
          mistakes={step?.mistakes ?? null}
          notice={step?.notice ?? null}
          focusId={step?.focusId ?? null}
          historyState={historyState}
          waiting={waiting}
          writtenKind={writtenKind}
          freeTick={freeTick}
          onGoToField={moveFocus}
        />
      )}
    </>
  );
}
