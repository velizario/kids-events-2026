import type { ReactNode, Ref } from "react";
import { Form } from "react-router";

import { sofiaDay } from "../domain/event-details";
import type { MyEvent } from "../domain/my-event";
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
        <State isPublic={state === "published"}>{eventStates[state]}</State>
      </p>
      {state === "refused" && (
        <p className="mt-2 whitespace-pre-line">
          {formatRefusalReason(refusalReason)}
        </p>
      )}
      {state === "published" && (
        <a
          href={`/events/${eventId}`}
          className="mt-1 inline-block py-2 underline"
        >
          {accountTexts.toEvent}
          <span className="sr-only">: {title}</span>
        </a>
      )}
    </article>
  );
}

function State({
  isPublic,
  children,
}: {
  isPublic: boolean;
  children: ReactNode;
}) {
  return (
    <strong
      className={`inline-block rounded-xl px-3 py-1 ${isPublic ? "bg-tile-sun" : "border border-line"}`}
    >
      {children}
    </strong>
  );
}
