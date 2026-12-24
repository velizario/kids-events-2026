import type { Ref } from "react";
import { Form } from "react-router";

import { sofiaDay } from "../domain/event-details";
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
import { RefusedChange } from "./refused-change";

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
    <main className="mx-auto max-w-xl p-6 wrap-anywhere">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-3xl font-bold outline-hidden"
      >
        {accountTexts.myEventsTitle}
      </h1>
      <p className="mt-2">{formatSignedInAs(email)}</p>
      <p className="mt-2">
        {events.length > 0 ? accountTexts.myEventsIntro : accountTexts.noEvents}
      </p>
      {showsAdmin && (
        <a href="/admin" className="mt-2 inline-block py-2 underline">
          {adminTexts.title}
        </a>
      )}
      <a
        href="/submit-event"
        className="mt-4 block rounded-2xl bg-action px-4 py-3 text-center font-bold text-white"
      >
        {texts.submitTitle}
      </a>
      {events.length > 0 && (
        <ul role="list" className="mt-6 space-y-4">
          {events.map((event) => (
            <li key={event.eventId}>
              <Item event={event} asOf={asOf} />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-8 flex flex-col items-start gap-2 border-t-2 border-line pt-4">
        <Form method="post" action="/sign-out">
          <button
            type="submit"
            disabled={waiting}
            className="rounded-2xl border border-ink bg-white px-4 py-3 font-bold disabled:opacity-60"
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
    </main>
  );
}

function Item({ event, asOf }: { event: MyEvent; asOf: string }) {
  const { eventId, title, state, refusalReason, startsAt } = event;
  return (
    <article className="rounded-2xl border border-line bg-white px-4 py-3">
      <h2 className="text-lg font-bold">{title}</h2>
      {startsAt && (
        <p className="mt-1 text-muted">
          <time dateTime={startsAt}>
            {formatDay(sofiaDay(startsAt), asOf)}, {formatTime(startsAt)}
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
      {state === "published" && event.changeState === "waiting" && (
        <p className="mt-2">{myEventTexts.changeWaits}</p>
      )}
      {state === "published" && <RefusedChange {...event} />}
      {(state === "published" || state === "cancelled") && (
        <a
          href={`/events/${eventId}`}
          className="mt-1 mr-4 inline-block py-2 underline"
        >
          {accountTexts.toEvent}
          <span className="sr-only">: {title}</span>
        </a>
      )}
      {(state === "published" ||
        state === "cancelled" ||
        state === "waiting") && (
        <a
          href={`/my-events/${eventId}`}
          className="mt-1 inline-block py-2 underline"
        >
          {state === "waiting" ? myEventTexts.withdraw : myEventTexts.manage}
          <span className="sr-only">: {title}</span>
        </a>
      )}
    </article>
  );
}

export function StateLabel({ state }: { state: EventState }) {
  return (
    <strong
      className={`inline-block rounded-xl px-3 py-1 ${state === "published" ? "bg-tile-sun" : "border border-line"}`}
    >
      {eventStates[state]}
    </strong>
  );
}
