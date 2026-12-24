import type { ReactNode, Ref } from "react";
import { Form } from "react-router";

import { sofiaDay } from "../domain/event-details";
import {
  canChange,
  type MyEventDetails,
  type MyEventNotice,
  type MyEventStep,
} from "../domain/my-event";
import { accountTexts } from "../texts/accounts-bg";
import { formatDay, formatRefusalReason, formatTime } from "../texts/bg";
import { myEventNotices, myEventTexts } from "../texts/my-event-bg";
import { StateLabel } from "./my-events";
import { Notice } from "./notice";
import { RefusedChange } from "./refused-change";

const MAIN_BUTTON =
  "rounded-2xl bg-action px-4 py-3 text-center font-bold text-white disabled:opacity-60";
const OTHER_BUTTON =
  "rounded-2xl border border-ink bg-white px-4 py-3 text-center font-bold disabled:opacity-60";

/** One's own event: where it stands and what its organiser can do. */
export function MyEventView({
  mine,
  asOf,
  notice,
  headingRef,
  waiting,
}: {
  mine: MyEventDetails;
  /** The moment the page was made for, as ISO 8601. */
  asOf: string;
  /** What became of the last step. */
  notice: MyEventNotice | null;
  headingRef: Ref<HTMLHeadingElement>;
  /** An answer is on its way, so nothing can be sent again. */
  waiting: boolean;
}) {
  const { event, state, refusalReason, changeState } = mine;
  const isOpenToChange = canChange(mine);
  const next = event.performances[0] ?? event.lastPerformance;
  const changeWaits = changeState === "waiting";
  const step = (intent: MyEventStep, name: string, isMain = false) => (
    <Form method="post" preventScrollReset className="mt-3 grid">
      <button
        type="submit"
        name="intent"
        value={intent}
        disabled={waiting}
        className={isMain ? MAIN_BUTTON : OTHER_BUTTON}
      >
        {name}
      </button>
    </Form>
  );

  return (
    <main className="mx-auto max-w-xl p-6 wrap-anywhere">
      <a href="/my-events" className="inline-block py-2 underline">
        {accountTexts.backToMyEvents}
      </a>
      {notice && (
        <div className="my-4">
          <Notice autoFocus>{myEventNotices[notice]}</Notice>
        </div>
      )}
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-3xl font-bold outline-hidden"
      >
        {event.title}
      </h1>
      {next && (
        <p className="mt-1 text-muted">
          <time dateTime={next.startsAt}>
            {formatDay(sofiaDay(next.startsAt), asOf)},{" "}
            {formatTime(next.startsAt)}
          </time>
        </p>
      )}
      <p className="mt-2">
        <StateLabel state={state} />
      </p>
      {state === "refused" && (
        <p className="mt-2 whitespace-pre-line">
          {formatRefusalReason(refusalReason)}
        </p>
      )}
      {!isOpenToChange && <RefusedChange {...mine} />}
      {(state === "published" || state === "cancelled") && (
        <a
          href={`/events/${event.eventId}`}
          className="mt-1 inline-block py-2 underline"
        >
          {myEventTexts.toPage}
        </a>
      )}

      <div className="mt-6 grid gap-8">
        {state === "waiting" && (
          <Part
            id="withdraw"
            heading={myEventTexts.withdrawHeading}
            details={myEventTexts.withdrawDetails}
          >
            {step("withdraw", myEventTexts.withdraw)}
          </Part>
        )}
        {state !== "waiting" && changeWaits && (
          <Part
            id="withdraw"
            heading={myEventTexts.withdrawChangeHeading}
            details={myEventTexts.changeWaits}
          >
            <p className="mt-2">{myEventTexts.withdrawChangeDetails}</p>
            {step("withdraw", myEventTexts.withdrawChange)}
          </Part>
        )}
        {isOpenToChange && (
          <Part
            id="change"
            heading={myEventTexts.changeHeading}
            details={myEventTexts.changeDetails}
          >
            <RefusedChange {...mine} />
            <a
              href={`/my-events/${event.eventId}/change`}
              className={`mt-3 block ${MAIN_BUTTON}`}
            >
              {myEventTexts.change}
            </a>
          </Part>
        )}
        {state === "published" && (
          <Part
            id="cancel"
            heading={myEventTexts.cancelHeading}
            details={myEventTexts.cancelDetails}
          >
            {changeWaits && (
              <p className="mt-2">{myEventTexts.cancelWithdrawsChange}</p>
            )}
            {step("cancel", myEventTexts.cancel)}
          </Part>
        )}
        {state === "cancelled" && (
          <Part
            id="restore"
            heading={myEventTexts.restoreHeading}
            details={myEventTexts.restoreDetails}
          >
            {step("restore", myEventTexts.restore, true)}
          </Part>
        )}
      </div>
    </main>
  );
}

function Part({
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
      {children}
    </section>
  );
}
