import type { Ref } from "react";
import { Form } from "react-router";

import { sofiaDay } from "../domain/event-details";
import { eventColour } from "../domain/list-colours";
import {
  canChange,
  type MyEventDetails,
  type MyEventNotice,
  type MyEventStep,
} from "../domain/my-event";
import { accountTexts } from "../texts/accounts-bg";
import { formatDay, formatRefusalReason, formatTime } from "../texts/bg";
import { myEventNotices, myEventTexts } from "../texts/my-event-bg";
import { MAIN_BUTTON, OTHER_BUTTON } from "./buttons";
import { CARD_BACKGROUNDS, CARD_CORNERS } from "./event-card";
import { EventPicture } from "./event-picture";
import { StateLabel } from "./my-events";
import { Notice } from "./notice";
import { pageSides } from "./page-sides";
import { Part, PARTS } from "./part";
import { RefusedChange } from "./refused-change";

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
    <main className={`pt-2 pb-8 wrap-anywhere ${pageSides(true)}`}>
      <a href="/my-events" className="inline-block py-2 underline">
        {accountTexts.backToMyEvents}
      </a>
      {notice && (
        <div className="my-4">
          <Notice autoFocus>{myEventNotices[notice]}</Notice>
        </div>
      )}
      <div className="min-[68rem]:grid min-[68rem]:grid-cols-2 min-[68rem]:items-start min-[68rem]:gap-x-12">
        <article
          className={`p-3.25 pb-6.5 ${CARD_BACKGROUNDS[eventColour(event.eventId)]} ${CARD_CORNERS}`}
        >
          <EventPicture
            category={event.category}
            eventId={event.eventId}
            size="aspect-[1.75] w-full rounded-[0.8125rem] rounded-br-[3.875rem]"
          />
          {/* Not up to the edge, because of the large corner. */}
          <div className="px-1.75 pt-4 pr-6">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="text-4xl/9 outline-hidden"
            >
              {event.title}
            </h1>
            {next && (
              <p className="mt-1.5 font-heading text-2xl/7 font-black">
                <time dateTime={next.startsAt}>
                  {formatDay(sofiaDay(next.startsAt), asOf)},{" "}
                  {formatTime(next.startsAt)}
                </time>
              </p>
            )}
            <p className="mt-3">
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
          </div>
        </article>

        <div className={`mt-6 min-[68rem]:mt-0 ${PARTS}`}>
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
      </div>
    </main>
  );
}
