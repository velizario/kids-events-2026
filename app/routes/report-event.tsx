import { data, redirect, useNavigation } from "react-router";

import { NOTICE_ID } from "../components/notice";
import { KIND_ID, MESSAGE_ID, ReportFormView } from "../components/report-form";
import { isEventId } from "../domain/event-id";
import {
  EMPTY_REPORT,
  parseReport,
  type ReportForm,
  type ReportMistakes,
  type ReportNotice,
} from "../domain/report";
import { TRAP_FIELD } from "../domain/submission-fields";
import { emailSettings } from "../lib/email-settings.server";
import { loadEventDetails } from "../lib/event-details.server";
import { readFormFields } from "../lib/form-fields.server";
import { sendDueReportsAfterAnswer } from "../lib/send-emails.server";
import { sendReport } from "../lib/send-report.server";
import { useFocusAfterAnswer } from "../lib/use-focus";
import { texts } from "../texts/bg";
import { reportTexts } from "../texts/report-bg";
import type { Route } from "./+types/report-event";

export { ErrorPage as ErrorBoundary } from "./error-page";

const notFound = () => data(null, { status: 404 });

export async function loader({ request, params }: Route.LoaderArgs) {
  // Without emails nobody would hear of a report.
  if (!emailSettings()) throw notFound();
  const loaded = await loadEventDetails(request, params.eventId, new Date());
  if (loaded.status === "notFound") throw notFound();
  // Without the event, the form still keeps what was typed.
  return { title: loaded.status === "found" ? loaded.event.title : null };
}

type Answer = {
  form: ReportForm;
  mistakes: ReportMistakes;
  notice: ReportNotice | null;
};

export async function action({ request, params }: Route.ActionArgs) {
  const settings = emailSettings();
  if (!settings || !isEventId(params.eventId)) throw notFound();
  const fields = await readFormFields(request);
  if (!fields) return tell(EMPTY_REPORT, "tooLarge", 413);

  const form = {
    kind: fields.get("kind") ?? "",
    message: fields.get("message") ?? "",
  };
  if (fields.getAll(TRAP_FIELD).some((value) => value !== "")) {
    return tell(form, "trapFilled", 422);
  }
  const parsed = parseReport(form);
  if ("mistakes" in parsed) {
    return answer({ form, mistakes: parsed.mistakes, notice: null }, 422);
  }

  const { eventId } = params;
  switch (await sendReport(request, settings.siteKey, eventId, parsed.report)) {
    case "received":
      sendDueReportsAfterAnswer();
      return redirect(`/events/${eventId}/report/sent`, 303);
    case "notFound":
      throw notFound();
    case "tooMany":
      return tell(form, "tooMany", 429);
    case "failed":
      return tell(form, "notConfirmed", 503);
  }
}

/** In the browser, so that a lost connection doesn't end on the error page. */
export async function clientAction({
  request,
  serverAction,
}: Route.ClientActionArgs) {
  const fields = await request.clone().formData();
  try {
    return await serverAction();
  } catch (error) {
    // What `fetch` throws without an answer.
    if (!(error instanceof TypeError)) throw error;
    const typed = (name: string) => String(fields.get(name) ?? "");
    const form = { kind: typed("kind"), message: typed("message") };
    return tell(form, "noAnswer", 503);
  }
}

const tell = (form: ReportForm, notice: ReportNotice, status: number) =>
  answer({ form, mistakes: {}, notice }, status);

function answer(said: Answer, status: number) {
  return data(said, { status });
}

/** What the visitor has to look at first. */
function focusOf(answer: Answer | undefined): string | null {
  if (!answer) return null;
  if (answer.notice) return NOTICE_ID;
  return answer.mistakes.kind ? KIND_ID : MESSAGE_ID;
}

export default function ReportEvent({
  loaderData,
  actionData,
  params,
}: Route.ComponentProps) {
  const waiting = useNavigation().state !== "idle";
  const focusId = focusOf(actionData);
  useFocusAfterAnswer(actionData, focusId);
  const title = `${reportTexts.title} | ${texts.siteName}`;

  return (
    <>
      <title>{actionData ? `${texts.tryAgain}: ${title}` : title}</title>
      <ReportFormView
        eventId={params.eventId}
        title={loaderData.title}
        form={actionData?.form ?? EMPTY_REPORT}
        mistakes={actionData?.mistakes ?? {}}
        notice={actionData?.notice ?? null}
        focusId={focusId}
        waiting={waiting}
      />
    </>
  );
}
