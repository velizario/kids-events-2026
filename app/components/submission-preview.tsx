import { Form } from "react-router";

import {
  type DateRow,
  type SubmissionForm,
  TEXT_FIELDS,
} from "../domain/submission";
import type { EventPreview } from "../domain/submission-preview";
import { texts } from "../texts/bg";
import { EventDetailsView } from "./event-details";

export const PREVIEW_HEADING_ID = "preview-heading";

/** The event as its page will show it, before anything is sent. */
export function SubmissionPreview({
  form,
  event,
  contactEmail,
  asOf,
  waiting,
}: {
  /** As typed, for going back to the form. */
  form: SubmissionForm;
  event: EventPreview;
  contactEmail: string;
  asOf: string;
  /** An answer is on its way, so nothing can be sent again. */
  waiting: boolean;
}) {
  return (
    // What gets the focus must not end up behind the organiser's button.
    <main className="mx-auto max-w-xl [&_a]:scroll-mb-24 [&_button]:scroll-mb-24">
      <section
        id="preview"
        aria-labelledby={PREVIEW_HEADING_ID}
        className="m-4 rounded-2xl bg-tile-sun p-4 wrap-anywhere"
      >
        <h2
          id={PREVIEW_HEADING_ID}
          tabIndex={-1}
          autoFocus
          className="text-xl font-bold outline-hidden"
        >
          {texts.previewHeading}
        </h2>
        <p className="mt-1">{texts.previewNotSent}</p>
        <p className="mt-2">
          {texts.yourEmail}: <strong>{contactEmail}</strong>.{" "}
          {texts.emailNotPublic}
        </p>
      </section>
      <EventDetailsView event={event} asOf={asOf} />
      <Form method="post" preventScrollReset className="grid gap-3 p-4">
        <CarriedFields form={form} />
        <button
          type="submit"
          name="intent"
          value="edit"
          disabled={waiting}
          className="rounded-2xl border border-ink bg-white px-4 py-3 text-center font-bold disabled:opacity-60"
        >
          {texts.changeDetails}
        </button>
      </Form>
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
