import { Form } from "react-router";

import { NOTICE_ID } from "../domain/element-ids";
import {
  REPORT_KINDS,
  type ReportForm,
  type ReportMistakes,
  type ReportNotice,
} from "../domain/report";
import { reportMistakes, reportNotices, reportTexts } from "../texts/report-bg";
import { MAIN_BUTTON } from "./buttons";
import { ChoiceGroup } from "./choice-group";
import { FormField } from "./form-field";
import { PageOpening } from "./page-opening";
import { Notice } from "./notice";
import { pageSides } from "./page-sides";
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
    <main className="wrap-anywhere">
      <PageOpening hasStar heading={reportTexts.title}>
        {title !== null && (
          <p className="mt-2">
            {reportTexts.about}: <strong>{title}</strong>
          </p>
        )}
      </PageOpening>
      <div className={`pt-7 pb-8 ${pageSides(false)}`}>
        {notice && (
          <div className="mb-6">
            <Notice autoFocus={focusId === NOTICE_ID}>
              {reportNotices[notice]}
            </Notice>
          </div>
        )}
        <Form method="post" className="grid grid-cols-1 gap-4.5" noValidate>
          <ChoiceGroup
            id={KIND_ID}
            name="kind"
            label={reportTexts.kind}
            options={REPORT_KINDS.map((kind) => ({
              value: kind,
              name: reportTexts.kinds[kind],
            }))}
            chosen={form.kind}
            mistake={mistakes.kind ? reportMistakes.kind[mistakes.kind] : null}
            autoFocus={focusId === KIND_ID}
            isList
          />
          <FormField
            id={MESSAGE_ID}
            label={reportTexts.message}
            required={false}
            withStar
            hint={`${reportTexts.messageHint} ${reportTexts.noPersonalData}`}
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
            className={MAIN_BUTTON}
          >
            {reportTexts.send}
          </button>
        </Form>
        <p className="mt-4 text-muted">{reportTexts.details}</p>
        <div className="mt-2 grid justify-items-start">
          <a href="/privacy" className="py-2 underline">
            {reportTexts.toPrivacy}
          </a>
          <a href={`/events/${eventId}`} className="py-2 underline">
            {reportTexts.backToEvent}
          </a>
        </div>
      </div>
    </main>
  );
}
