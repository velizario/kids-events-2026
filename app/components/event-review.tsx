import type { ReactNode } from "react";
import { Form } from "react-router";

import type { EventReview, ReviewAnswer } from "../domain/review";
import { adminTexts } from "../texts/admin-bg";
import {
  formatDecision,
  formatRefusalReason,
  reviewMistakes,
  reviewNotices,
  reviewTexts,
  texts,
} from "../texts/bg";
import { EventDetailsView } from "./event-details";
import { FormField } from "./form-field";
import { Notice, NOTICE_ID } from "./notice";
import { DECISION_ID, REASON_ID } from "./review-field-ids";

/** A sent event for the admin: what it is, the event itself, and the choice. */
export function EventReviewView({
  asOf,
  review,
  isOver,
  answer,
  focusId,
  waiting,
  hasAdminPages,
}: {
  /** The moment the page was made for, as ISO 8601. */
  asOf: string;
  /** Null if a decision failed and the event couldn't be loaded either. */
  review: EventReview | null;
  /** The event can only be refused. */
  isOver: boolean;
  /** What came of the last request, if it didn't decide. */
  answer: ReviewAnswer | null;
  /** The ID of what gets the focus when the page opens. */
  focusId: string | null;
  /** An answer is on its way, so nothing can be sent again. */
  waiting: boolean;
  /** The admin can sign in, and there hide events and block senders. */
  hasAdminPages: boolean;
}) {
  return (
    <main className="mx-auto max-w-xl">
      {review ? (
        <>
          <About review={review} isOver={isOver} />
          {/* With its ID it would link to calendar files, which aren't there
              before the event is public. */}
          <EventDetailsView
            event={{ ...review.event, eventId: undefined }}
            asOf={asOf}
            isPreview
          />
        </>
      ) : (
        <div className="px-4 pt-6">
          <h1 className="text-2xl font-bold">{reviewTexts.title}</h1>
          <p className="mt-2">{reviewTexts.eventNotShown}</p>
        </div>
      )}
      {!review?.decision && (
        <Choice
          isOver={isOver}
          answer={answer}
          focusId={focusId}
          waiting={waiting}
        />
      )}
      {review && hasAdminPages && (
        <a
          href={`/admin/events/${review.event.eventId}`}
          className="mx-4 mb-8 inline-block py-2 underline"
        >
          {adminTexts.toAdminEvent}
        </a>
      )}
    </main>
  );
}

/** The box above the event: what to do or what was decided, and who sent it. */
function About({
  review,
  isOver,
}: {
  review: EventReview;
  isOver: boolean;
}) {
  const { decision, isPublished, refusalReason, contactEmail } = review;
  const headingId = decision ? DECISION_ID : "review-heading";

  return (
    <section
      id="review"
      aria-labelledby={headingId}
      className="m-4 rounded-2xl bg-tile-sun p-4 wrap-anywhere"
    >
      <h2
        id={headingId}
        tabIndex={-1}
        autoFocus={decision !== null}
        className="text-xl font-bold outline-hidden"
      >
        {decision
          ? formatDecision(decision, isPublished)
          : isOver
            ? reviewTexts.overHeading
            : reviewTexts.heading}
      </h2>
      <p className="mt-1">
        {decision ? reviewTexts.firstStands : reviewTexts.details}
      </p>
      {decision === "approved" && isPublished && (
        <a
          href={`/events/${review.event.eventId}`}
          className="mt-1 inline-block py-2 font-bold underline"
        >
          {reviewTexts.toEvent}
        </a>
      )}
      {decision === "refused" && (
        <p className="mt-2 whitespace-pre-line">
          {formatRefusalReason(refusalReason)}
        </p>
      )}
      <p className="mt-2">
        {reviewTexts.senderEmail}:{" "}
        <a href={mailto(contactEmail)} className="font-bold underline">
          {contactEmail}
        </a>
        . {texts.emailNotPublic}
      </p>
    </section>
  );
}

/** An address can hold `?`, which would start a subject or another receiver. */
export function mailto(address: string): string {
  return `mailto:${encodeURIComponent(address).replace("%40", "@")}`;
}

function Choice({
  isOver,
  answer,
  focusId,
  waiting,
}: {
  isOver: boolean;
  answer: ReviewAnswer | null;
  focusId: string | null;
  waiting: boolean;
}) {
  const notice = answer?.notice ?? (isOver ? "over" : null);
  const mistake = answer?.mistake;

  return (
    <div className="grid gap-10 p-4 pb-8">
      {notice && (
        <Notice autoFocus={focusId === NOTICE_ID}>{reviewNotices[notice]}</Notice>
      )}
      {!isOver && (
        <Option
          id="publish"
          heading={reviewTexts.publishHeading}
          details={reviewTexts.publishDetails}
        >
          <button
            type="submit"
            name="intent"
            value="approved"
            disabled={waiting}
            className="rounded-2xl bg-action px-4 py-3 text-center font-bold text-white disabled:opacity-60"
          >
            {reviewTexts.publish}
          </button>
        </Option>
      )}
      <Option
        id="refuse"
        heading={reviewTexts.refuseHeading}
        details={reviewTexts.refuseDetails}
      >
        <FormField
          id={REASON_ID}
          label={reviewTexts.reason}
          required={false}
          hint={reviewTexts.reasonHint}
          mistake={mistake ? reviewMistakes[mistake] : null}
        >
          {(control) => (
            <textarea
              {...control}
              name="reason"
              defaultValue={answer?.reason}
              autoFocus={focusId === REASON_ID}
              rows={4}
            />
          )}
        </FormField>
        <button
          type="submit"
          name="intent"
          value="refused"
          disabled={waiting}
          className="rounded-2xl border border-ink bg-white px-4 py-3 text-center font-bold disabled:opacity-60"
        >
          {reviewTexts.refuse}
        </button>
      </Option>
    </div>
  );
}

/** One of the two choices, with a form of its own. */
function Option({
  id,
  heading,
  details,
  children,
}: {
  id: string;
  heading: string;
  details: string;
  children: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 border-t-2 border-line pt-4"
    >
      <h2 id={headingId} className="text-xl font-bold">
        {heading}
      </h2>
      <p className="mt-1">{details}</p>
      {/* The focus goes to what is new, so the page needn't go to its top. */}
      <Form method="post" preventScrollReset className="mt-3 grid gap-4">
        {children}
      </Form>
    </section>
  );
}
