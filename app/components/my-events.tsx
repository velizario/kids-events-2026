import type { ReactNode, Ref } from "react";
import { Form } from "react-router";

import { sofiaDay } from "../domain/event-details";
import { type CardColour, cardColour } from "../domain/list-colours";
import type { EventState, MyEvent } from "../domain/my-event";
import {
  accountTexts,
  eventStates,
  formatSignedInAs,
} from "../texts/accounts-bg";
import { adminTexts } from "../texts/admin-bg";
import {
  formatDay,
  formatRefusalReason,
  formatTime,
  texts,
} from "../texts/bg";
import { myEventTexts } from "../texts/my-event-bg";
import { MAIN_BUTTON, OTHER_BUTTON } from "./buttons";
import { CARD_BACKGROUNDS } from "./event-card";
import { EventPicture } from "./event-picture";
import { PageOpening } from "./page-opening";
import { pageSides } from "./page-sides";
import { RefusedChange } from "./refused-change";
import { Mark, Tick } from "./tick";

/** The place of a day whose background is `cream`, as this page. */
const CREAM_DAY = 1;

/** An organiser's events, each with what became of it. */
export function MyEventsView({
  email,
  events,
  asOf,
  showsAdmin,
  headingRef,
  waiting,
}: {
  email: string;
  events: MyEvent[];
  /** The moment the page was made for, as ISO 8601. */
  asOf: string;
  /** The admin, who also has pages of their own. */
  showsAdmin: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  waiting: boolean;
}) {
  return (
    <main className="wrap-anywhere">
      <PageOpening
        heading={accountTexts.myEventsTitle}
        headingRef={headingRef}
        isWide
      >
        <p>{formatSignedInAs(email)}</p>
        <p className="mt-2">
          {events.length > 0
            ? accountTexts.myEventsIntro
            : accountTexts.noEvents}
        </p>
        {showsAdmin && (
          <a href="/admin" className="mt-2 inline-block py-2 underline">
            {adminTexts.title}
          </a>
        )}
      </PageOpening>
      <div className={`pt-5 pb-8 min-[68rem]:pt-8 ${pageSides(true)}`}>
        <a
          href="/submit-event"
          className={`block min-[68rem]:w-75 ${MAIN_BUTTON}`}
        >
          {texts.submitTitle}
        </a>
        {events.length > 0 && (
          <ul
            role="list"
            className="mt-5 grid gap-3.5 min-[68rem]:mt-6 min-[68rem]:grid-cols-2 min-[68rem]:gap-5"
          >
            {events.map((event, place) => (
              <li key={event.eventId}>
                <Item
                  event={event}
                  colour={cardColour(CREAM_DAY, place)}
                  asOf={asOf}
                />
              </li>
            ))}
          </ul>
        )}
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-ink/25 pt-4.5">
          <Form method="post" action="/sign-out">
            <button
              type="submit"
              disabled={waiting}
              className={OTHER_BUTTON}
            >
              {accountTexts.signOut}
            </button>
          </Form>
          <a href="/delete-account" className="py-2 underline">
            {accountTexts.deleteAccount}
          </a>
          <a href="/" className="py-2 underline">
            {texts.backToList}
          </a>
        </div>
      </div>
    </main>
  );
}

/** On a wide screen everything stands right of the drawing. */
function Item({
  event,
  colour,
  asOf,
}: {
  event: MyEvent;
  colour: CardColour;
  asOf: string;
}) {
  const { eventId, title, category, state, refusalReason, startsAt } = event;
  return (
    <article
      className={`grid h-full grid-cols-[6.5rem_minmax(0,1fr)] content-start gap-x-3.5 p-3 min-[68rem]:grid-cols-[9.375rem_minmax(0,1fr)] min-[68rem]:grid-rows-[auto_1fr] min-[68rem]:gap-x-4.5 ${CARD_BACKGROUNDS[colour]} rounded-[1.375rem] rounded-br-[3.75rem]`}
    >
      <div className="min-[68rem]:row-span-2">
        <EventPicture
          category={category}
          eventId={eventId}
          size="aspect-square w-full rounded-[0.8125rem] rounded-br-[2.25rem]"
        />
      </div>
      <div>
        <h2 className="pt-0.5 text-[1.6875rem]/7.5">{title}</h2>
        {startsAt && (
          <p className="mt-1 font-heading text-[1.3125rem]/6 font-black">
            <time dateTime={startsAt}>
              {formatDay(sofiaDay(startsAt), asOf)}, {formatTime(startsAt)}
            </time>
          </p>
        )}
        <p className="mt-2">
          <StateLabel state={state} />
        </p>
      </div>
      {/* Not up to the edge, because of the large corner. */}
      <div className="col-span-2 px-1.5 pt-1.5 pr-6 pb-1 min-[68rem]:col-span-1 min-[68rem]:pl-0">
        {state === "refused" && (
          <p className="mt-1.5 whitespace-pre-line">
            {formatRefusalReason(refusalReason)}
          </p>
        )}
        {event.changeState === "waiting" && (
          <p className="mt-1.5">{myEventTexts.changeWaits}</p>
        )}
        <RefusedChange {...event} />
        {(state === "published" || state === "cancelled") && (
          <a
            href={`/events/${eventId}`}
            className="mr-4.5 inline-block py-2 underline"
          >
            {accountTexts.toEvent}
            <span className="sr-only">: {title}</span>
          </a>
        )}
        {(state === "published" ||
          state === "cancelled" ||
          state === "waiting" ||
          event.changeState === "waiting") && (
          <a
            href={`/my-events/${eventId}`}
            className="inline-block py-2 underline"
          >
            {state === "waiting" ? myEventTexts.withdraw : myEventTexts.manage}
            <span className="sr-only">: {title}</span>
          </a>
        )}
      </div>
    </article>
  );
}

const STATE_LOOKS: Partial<
  Record<EventState, { colours: string; mark: ReactNode }>
> = {
  published: { colours: "bg-tile-sun", mark: <Tick /> },
  waiting: { colours: "bg-white", mark: <Mark path="M8 3a5 5 0 1 0 .01 0z" /> },
  refused: {
    colours: "bg-white text-action",
    mark: <Mark path="M3.5 3.5l9 9m0-9l-9 9" />,
  },
};

/** The mark is only decoration: the word says it all. */
export function StateLabel({ state }: { state: EventState }) {
  const look = STATE_LOOKS[state];
  return (
    <strong
      className={`inline-flex items-center gap-1.75 rounded-xl px-2.75 py-0.75 ${look?.colours ?? "bg-white"}`}
    >
      {look?.mark}
      {eventStates[state]}
    </strong>
  );
}
