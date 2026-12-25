import { Form } from "react-router";

import {
  REPORT_KINDS,
  type ReportForm,
  type ReportMistakes,
  type ReportNotice,
} from "../domain/report";
import { reportMistakes, reportNotices, reportTexts } from "../texts/report-bg";
import { FormField, StarExplanation } from "./form-field";
import { Notice, NOTICE_ID } from "./notice";
import { TrapField } from "./trap-field";

export const KIND_ID = "field-kind";
export const MESSAGE_ID = "field-message";

/** What a visitor sends about an event that isn't right. */
export function ReportFormView({
  eventId,
  title,
  form,
  mistakes,
  notice,
  focusId,
  waiting,
}: {
  eventId: string;
  /** Null if the event couldn't be loaded. */
  title: string | null;
  form: ReportForm;
  mistakes: ReportMistakes;
  notice: ReportNotice | null;
  /** The ID of what gets the focus when the page opens. */
  focusId: string | null;
  /** An answer is on its way, so nothing can be sent again. */
  waiting: boolean;
}) {
  return (
    <main className="mx-auto max-w-xl p-6 wrap-anywhere">
      <h1 className="text-3xl font-bold">{reportTexts.title}</h1>
      {title !== null && (
        <p className="mt-2">
          {reportTexts.about}: <strong>{title}</strong>
        </p>
      )}
      {notice && (
        <div className="mt-4">
          <Notice autoFocus={focusId === NOTICE_ID}>
            {reportNotices[notice]}
          </Notice>
        </div>
      )}
      <p className="mt-2">{reportTexts.details}</p>
      <p className="mt-2">
        {reportTexts.noPersonalData}{" "}
        <a href="/privacy" className="underline">
          {reportTexts.toPrivacy}
        </a>
      </p>
      <StarExplanation />
      <Form method="post" className="mt-6 grid gap-6" noValidate>
        <FormField
          id={KIND_ID}
          label={reportTexts.kind}
          required
          withStar
          mistake={mistakes.kind ? reportMistakes.kind[mistakes.kind] : null}
        >
          {(control) => (
            <select
              {...control}
              name="kind"
              defaultValue={form.kind}
              autoFocus={focusId === KIND_ID}
            >
              <option value="">{reportTexts.choose}</option>
              {REPORT_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {reportTexts.kinds[kind]}
                </option>
              ))}
            </select>
          )}
        </FormField>
        <FormField
          id={MESSAGE_ID}
          label={reportTexts.message}
          required={false}
          withStar
          hint={reportTexts.messageHint}
          mistake={
            mistakes.message ? reportMistakes.message[mistakes.message] : null
          }
        >
          {(control) => (
            <textarea
              {...control}
              name="message"
              rows={4}
              defaultValue={form.message}
              autoFocus={focusId === MESSAGE_ID}
            />
          )}
        </FormField>
        <TrapField form={form} />
        <button
          type="submit"
          disabled={waiting}
          className="rounded-2xl bg-action px-4 py-3 text-center font-bold text-white disabled:opacity-60"
        >
          {reportTexts.send}
        </button>
      </Form>
      <a
        href={`/events/${eventId}`}
        className="mt-6 inline-block py-2 underline"
      >
        {reportTexts.backToEvent}
      </a>
    </main>
  );
}
