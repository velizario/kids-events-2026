import type { MouseEvent } from "react";
import { Form } from "react-router";

import {
  type DateRow,
  type SubmissionForm,
  TEXT_FIELDS,
} from "../domain/submission";
import type { EventPreview } from "../domain/submission-preview";
import { texts } from "../texts/bg";
import { MAIN_BUTTON, OTHER_BUTTON } from "./buttons";
import { EventDetailsView } from "./event-details";
import { WIDE_WIDTH } from "./page-sides";
import { PREVIEW_HEADING_ID } from "./submission-field-ids";

/** The event as its page will show it, before anything is sent. */
export function SubmissionPreview({
  form,
  event,
  eventId,
  contactEmail,
  asOf,
  historyState,
  waiting,
  onChangeDetails,
}: {
  /** As typed, for going back to the form. */
  form: SubmissionForm;
  event: EventPreview;
  /** Only an event that is being changed has one. */
  eventId?: string;
  contactEmail: string;
  asOf: string;
  /** What the browser's history keeps about this place. */
  historyState: string | null;
  /** An answer is on its way, so nothing can be sent again. */
  waiting: boolean;
  /** Can go back to the form without asking the server. */
  onChangeDetails: (click: MouseEvent) => void;
}) {
  return (
    <main className={WIDE_WIDTH}>
      {/* The margin is the wide side padding (2rem) minus the inner one. */}
      <div className="max-w-xl min-[68rem]:ml-3.5">
        <section
          id="preview"
          aria-labelledby={PREVIEW_HEADING_ID}
          className="mx-4.5 my-5 rounded-2xl bg-tile-sun p-4 wrap-anywhere"
        >
          <h2
            id={PREVIEW_HEADING_ID}
            tabIndex={-1}
            autoFocus
            className="text-xl font-bold outline-hidden"
          >
            {texts.previewHeading}
          </h2>
          <p className="mt-1">{texts.previewOnly}</p>
          <p className="mt-2">
            {texts.yourEmail}: <strong>{contactEmail}</strong>.{" "}
            {texts.emailNotPublic}
          </p>
        </section>
        <EventDetailsView event={event} asOf={asOf} isPreview publicId={eventId} />
        <Form
          method="post"
          preventScrollReset
          state={historyState}
          className="grid gap-3 px-4.5 pt-4 pb-8"
        >
          <CarriedFields form={form} />
          <button
            type="submit"
            name="intent"
            value="send"
            disabled={waiting}
            className={MAIN_BUTTON}
          >
            {texts.send}
          </button>
          <button
            type="submit"
            name="intent"
            value="edit"
            disabled={waiting}
            onClick={onChangeDetails}
            className={OTHER_BUTTON}
          >
            {texts.changeDetails}
          </button>
        </Form>
      </div>
    </main>
  );
}

const DATE_PARTS: (keyof DateRow)[] = ["day", "start", "end"];

/** Everything typed, as the form itself would send it. */
function CarriedFields({ form }: { form: SubmissionForm }) {
  return (
    <>
      {TEXT_FIELDS.map((name) => (
        <input key={name} type="hidden" name={name} defaultValue={form[name]} />
      ))}
      {form.free && <input type="hidden" name="free" value="yes" />}
      {form.dates.map((row, index) =>
        DATE_PARTS.map((part) => (
          <input
            key={`${part}-${index}`}
            type="hidden"
            name={part}
            defaultValue={row[part]}
          />
        )),
      )}
    </>
  );
}
