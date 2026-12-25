import { createContext, data, redirect, useNavigation } from "react-router";

import { SubmissionFormView } from "../components/submission-form";
import { SubmissionPreview } from "../components/submission-preview";
import { formOfEvent } from "../domain/change-form";
import { isEventId } from "../domain/event-id";
import { canChange } from "../domain/my-event";
import { EMPTY_FORM } from "../domain/submission";
import { requireAccounts } from "../lib/accounts-setting.server";
import {
  answerSubmission,
  type Sent,
  showNotice,
  tooLarge,
} from "../lib/answer-submission.server";
import { changeMyEvent, loadMyEvent } from "../lib/organiser-account.server";
import {
  organiserSession,
  requireOrganiser,
  withOrganiser,
} from "../lib/organiser-session.server";
import { sendDueEmailsAfterAnswer } from "../lib/send-emails.server";
import { readSubmissionRequest } from "../lib/submission-request.server";
import { keepWhatWasTyped, submissionPageTitle } from "../lib/submission-steps";
import { useFreeTick } from "../lib/use-free-tick";
import { moveFocus, useSubmissionSteps } from "../lib/use-submission-steps";
import { useWrittenKind } from "../lib/use-written-kind";
import { myEventTexts } from "../texts/my-event-bg";
import type { Route } from "./+types/change-event";

export { ErrorPage as ErrorBoundary } from "./error-page";

export const middleware: Route.MiddlewareFunction[] = [withOrganiser];

/**
 * True once a step was answered. Without scripts the page is made again right
 * after it, and asking the database again could fail and lose what was typed.
 */
const isAnswered = createContext(false);

function notFound() {
  return data(null, { status: 404 });
}

export async function loader({ request, params, context }: Route.LoaderArgs) {
  requireAccounts();
  const { eventId } = params;
  if (!isEventId(eventId)) throw notFound();
  if (context.get(isAnswered)) return { form: null };

  const { organiser, session } = requireOrganiser(context);
  const mine = await loadMyEvent(request, organiser, eventId);
  if (mine === "signedOut") {
    session.end();
    throw redirect("/sign-in");
  }
  if (mine === "notFound") throw notFound();
  if (mine === "failed") throw data(null, { status: 503 });
  // Its own page says why not, and what is possible.
  if (!canChange(mine)) throw redirect(`/my-events/${eventId}`);
  return { form: formOfEvent(mine.event, organiser.email, new Date()) };
}

/** Asking again after each step could fail, and lose what was typed. */
export function shouldRevalidate() {
  return false;
}

export async function action({ request, params, context }: Route.ActionArgs) {
  requireAccounts();
  const { eventId } = params;
  if (!isEventId(eventId)) throw notFound();
  const sent = await readSubmissionRequest(request);
  if (!sent) throw tooLarge();
  context.set(isAnswered, true);

  const session = context.get(organiserSession);
  const { organiser } = session;
  // Not led to signing in: what was typed would be lost.
  if (!organiser) {
    return showNotice(
      sent.form,
      session.isUnclear ? "notConfirmed" : "signedOut",
    );
  }
  const form = { ...sent.form, contactEmail: organiser.email };
  return answerSubmission(
    { ...sent, form },
    async (submission): Promise<Sent> => {
      const outcome = await changeMyEvent(
        request,
        organiser,
        eventId,
        submission,
      );
      switch (outcome) {
        case "received":
          sendDueEmailsAfterAnswer();
          return { goTo: `/my-events/${eventId}` };
        // What was typed stays: maybe an earlier try was stored, and this one
        // is different.
        case "changeWaits":
          return { notice: "changeWaits" };
        case "notPossible":
          return { notice: "notChangeable" };
        case "notFound":
          throw notFound();
        case "tooMany":
          return { notice: "tooMany" };
        case "signedOut":
          session.end();
          return { notice: "signedOut" };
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

export default function ChangeEvent({
  params,
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const { step, returnToForm, historyState } = useSubmissionSteps(actionData);
  const writtenKind = useWrittenKind();
  const freeTick = useFreeTick();
  const waiting = useNavigation().state !== "idle";
  const form = step?.form ?? loaderData.form ?? EMPTY_FORM;

  return (
    <>
      <title>{submissionPageTitle(myEventTexts.changeTitle, step)}</title>
      {step?.name === "preview" ? (
        <SubmissionPreview
          {...step}
          eventId={params.eventId}
          historyState={historyState}
          waiting={waiting}
          onChangeDetails={returnToForm}
        />
      ) : (
        <SubmissionFormView
          heading={myEventTexts.changeTitle}
          intro={myEventTexts.changeIntro}
          form={form}
          accountEmail={form.contactEmail}
          hasAccounts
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
