import type { ReactNode } from "react";
import { Form } from "react-router";

import { DECISION_ID, NOTICE_ID, REASON_ID } from "../domain/element-ids";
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
import { eventChanges } from "../texts/event-changes-bg";
import { MAIN_BUTTON, OTHER_BUTTON } from "./buttons";
import { EventDetailsView } from "./event-details";
import { FormField } from "./form-field";
import { Notice } from "./notice";
import { WIDE_SIDES, WIDE_WIDTH } from "./page-sides";
import { Part, PARTS, PARTS_BESIDE } from "./part";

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
    <main className={`pb-8 ${WIDE_WIDTH}`}>
      {review ? (
        <>
          <About review={review} isOver={isOver} />
          {review.changes && !review.decision && (
            <Changes review={review} changes={review.changes} />
          )}
          {/* With its ID it would link to calendar files, which aren't there
              before the event is public. */}
          <EventDetailsView
            event={{ ...review.event, eventId: undefined }}
            asOf={asOf}
            isPreview
            isWide
            publicId={(review.changes ?? review).event.eventId}
          />
        </>
      ) : (
        <div className={`pt-6 pb-5 ${WIDE_SIDES}`}>
          <h1 className="text-[2.75rem]">{reviewTexts.title}</h1>
          <p className="mt-2">{reviewTexts.eventNotShown}</p>
        </div>
      )}
      {!review?.decision && (
        <Choice
          isChange={Boolean(review?.changes)}
          isOver={isOver}
          answer={answer}
          focusId={focusId}
          waiting={waiting}
        />
      )}
      {review && hasAdminPages && (
        <div className={`mt-5 ${WIDE_SIDES}`}>
          <a
            href={`/admin/events/${(review.changes ?? review).event.eventId}`}
            className="inline-block py-2 underline"
          >
            {adminTexts.toAdminEvent}
          </a>
        </div>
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
  const { decision, refusalReason, contactEmail, changes } = review;
  // What the public sees of it.
  const { event, isPublished } = changes ?? review;
  const headingId = decision ? DECISION_ID : "review-heading";

  return (
    <section
      id="review"
      aria-labelledby={headingId}
      className={`py-4 wrap-anywhere ${WIDE_SIDES}`}
    >
      <div className="rounded-2xl bg-tile-sun p-4">
        <h2
          id={headingId}
          tabIndex={-1}
          autoFocus={decision !== null}
          className="text-[1.8125rem] outline-hidden"
        >
          {decision
            ? formatDecision(decision, isPublished, changes !== null)
            : isOver
              ? reviewTexts.overHeading
              : changes
                ? reviewTexts.changeHeading
                : reviewTexts.heading}
        </h2>
        <p className="mt-1">
          {decision === "withdrawn"
            ? reviewTexts.withdrawnDetails
            : decision
              ? reviewTexts.firstStands
              : changes
                ? reviewTexts.changeDetails
                : reviewTexts.details}
        </p>
        {changes && !decision && !isPublished && (
          <p className="mt-2">{reviewTexts.changeOfHidden}</p>
        )}
        {(decision === "approved" || (changes && !decision)) && isPublished && (
          <a
            href={`/events/${event.eventId}`}
            className="mt-1 inline-block py-2 font-bold underline"
          >
            {decision ? reviewTexts.toEvent : reviewTexts.toPublicVersion}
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
      </div>
    </section>
  );
}

/** What the change makes different from what is public now. */
function Changes({
  review,
  changes,
}: {
  review: EventReview;
  changes: NonNullable<EventReview["changes"]>;
}) {
  const rows = eventChanges(changes.event, review.event);
  return (
    <section
      id="changes"
      aria-labelledby="changes-heading"
      className={`pt-1 pb-5 wrap-anywhere ${WIDE_SIDES}`}
    >
      <h2 id="changes-heading" className="text-[1.875rem]">
        {reviewTexts.changesHeading}
      </h2>
      {rows.length === 0 && (
        <p className="mt-1">{reviewTexts.nothingDiffers}</p>
      )}
      <dl className="mt-2 space-y-3">
        {rows.map(({ label, before, after }) => (
          <div key={label}>
            <dt className="font-bold">{label}</dt>
            <dd className="whitespace-pre-line text-muted">
              {reviewTexts.before}: {before}
            </dd>
            <dd className="whitespace-pre-line">
              {reviewTexts.after}: {after}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** An address can hold `?`, which would start a subject or another receiver. */
export function mailto(address: string): string {
  return `mailto:${encodeURIComponent(address).replace("%40", "@")}`;
}

function Choice({
  isChange,
  isOver,
  answer,
  focusId,
  waiting,
}: {
  isChange: boolean;
  isOver: boolean;
  answer: ReviewAnswer | null;
  focusId: string | null;
  waiting: boolean;
}) {
  const notice = answer?.notice ?? (isOver ? "over" : null);
  const mistake = answer?.mistake;

  return (
    <div className={WIDE_SIDES}>
      {notice && (
        <div className="mb-5">
          <Notice autoFocus={focusId === NOTICE_ID}>
            {reviewNotices[notice]}
          </Notice>
        </div>
      )}
      <div className={`border-t border-ink/25 pt-5 ${PARTS} ${PARTS_BESIDE}`}>
        {!isOver && (
          <Option
            id="publish"
            heading={
              isChange ? reviewTexts.acceptHeading : reviewTexts.publishHeading
            }
            details={
              isChange ? reviewTexts.acceptDetails : reviewTexts.publishDetails
            }
          >
            <button
              type="submit"
              name="intent"
              value="approved"
              disabled={waiting}
              className={MAIN_BUTTON}
            >
              {isChange ? reviewTexts.accept : reviewTexts.publish}
            </button>
          </Option>
        )}
        <Option
          id="refuse"
          heading={
            isChange ? reviewTexts.refuseChangeHeading : reviewTexts.refuseHeading
          }
          details={
            isChange ? reviewTexts.refuseChangeDetails : reviewTexts.refuseDetails
          }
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
            className={OTHER_BUTTON}
          >
            {isChange ? reviewTexts.refuseChange : reviewTexts.refuse}
          </button>
        </Option>
      </div>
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
  return (
    <Part id={id} heading={heading} details={details}>
      {/* The focus goes to what is new, so the page needn't go to its top. */}
      <Form method="post" preventScrollReset className="mt-3 grid gap-4">
        {children}
      </Form>
    </Part>
  );
}
