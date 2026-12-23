import { useEffect, useRef } from "react";
import { data, useNavigation } from "react-router";

import { dateFieldId } from "../components/submission-field-ids";
import {
  FORM_HEADING_ID,
  SubmissionFormView,
} from "../components/submission-form";
import { MISTAKES_ID } from "../components/submission-mistakes";
import {
  PREVIEW_HEADING_ID,
  SubmissionPreview,
} from "../components/submission-preview";
import {
  EMPTY_FORM,
  EMPTY_ROW,
  MAX_DATES,
  parseSubmission,
  type SubmissionForm,
  type SubmissionMistakes,
} from "../domain/submission";
import { type EventPreview, previewOf } from "../domain/submission-preview";
import { readSubmissionRequest } from "../lib/submission-request.server";
import { texts } from "../texts/bg";
import type { Route } from "./+types/submit-event";

export { ErrorPage as ErrorBoundary } from "./error-page";

/** What is shown next. Everything typed goes along: nothing else keeps it. */
type Step = {
  form: SubmissionForm;
  /** The ID of what is new on the page, which gets the focus. */
  focusId: string;
} & (
  | { name: "form"; mistakes: SubmissionMistakes | null }
  | {
      name: "preview";
      event: EventPreview;
      contactEmail: string;
      /** The moment the preview was made for, as ISO 8601. */
      asOf: string;
    }
);

const NOT_CACHED = { "Cache-Control": "no-store" };

/** Answers to a POST, also the refused ones, hold what a visitor typed. */
export function headers({ actionHeaders }: Route.HeadersArgs) {
  return actionHeaders;
}

export async function action({ request }: Route.ActionArgs) {
  const sent = await readSubmissionRequest(request);
  if (!sent) throw data(null, { status: 413, headers: NOT_CACHED });

  const { intent, form } = sent;
  switch (intent) {
    case "add-date":
      return show(withAnotherDate(form));
    case "edit":
      return show({
        name: "form",
        form,
        mistakes: null,
        focusId: FORM_HEADING_ID,
      });
    default:
      // Also for a request that doesn't say what it wants: it is only checked.
      return preview(form);
  }
}

function show(step: Step, status = 200) {
  return data(step, { status, headers: NOT_CACHED });
}

function withAnotherDate(form: SubmissionForm): Step {
  const dates =
    form.dates.length < MAX_DATES ? [...form.dates, EMPTY_ROW] : form.dates;
  return {
    name: "form",
    form: { ...form, dates },
    mistakes: null,
    focusId: dateFieldId(dates.length - 1, "day"),
  };
}

function preview(form: SubmissionForm) {
  const now = new Date();
  const { submission, mistakes } = parseSubmission(form, now);
  if (mistakes) {
    return show({ name: "form", form, mistakes, focusId: MISTAKES_ID }, 422);
  }
  return show({
    name: "preview",
    form,
    event: previewOf(submission),
    contactEmail: submission.contact_email,
    asOf: now.toISOString(),
    focusId: PREVIEW_HEADING_ID,
  });
}

function moveFocus(id: string) {
  document.getElementById(id)?.focus();
}

function pageTitle(step: Step | undefined): string {
  const title = `${texts.submitTitle} | ${texts.siteName}`;
  if (step?.name === "preview") return `${texts.previewTitle}: ${title}`;
  return step?.mistakes ? `${texts.mistakesTitle}: ${title}` : title;
}

export default function SubmitEvent({ actionData: step }: Route.ComponentProps) {
  const waiting = useNavigation().state !== "idle";
  // On a page that comes from the server, `autofocus` moves the focus instead.
  const focused = useRef(step);

  useEffect(() => {
    if (!step || step === focused.current) return;
    focused.current = step;
    moveFocus(step.focusId);
  }, [step]);

  return (
    <>
      <title>{pageTitle(step)}</title>
      {step?.name === "preview" ? (
        <SubmissionPreview {...step} waiting={waiting} />
      ) : (
        <SubmissionFormView
          form={step?.form ?? EMPTY_FORM}
          mistakes={step?.mistakes ?? null}
          focusId={step?.focusId ?? null}
          waiting={waiting}
          onGoToField={moveFocus}
        />
      )}
    </>
  );
}
