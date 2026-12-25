import type { ReactNode } from "react";
import { Form } from "react-router";

import type { AdminEvent, AdminNotice } from "../domain/admin";
import { adminNotices, adminStates, adminTexts } from "../texts/admin-bg";
import { formatSource } from "../texts/emails-bg";
import { NotLoaded } from "./admin";
import { MAIN_BUTTON, OTHER_BUTTON } from "./buttons";
import { EventDetailsView } from "./event-details";
import { mailto } from "./event-review";
import { TICK_BOX, tickBoxLook } from "./form-field";
import { Notice } from "./notice";
import { Part } from "./part";

/** Any event for the admin: what it is, and hiding it or blocking its sender. */
export function AdminEventView({
  asOf,
  path,
  found,
  notice,
  waiting,
}: {
  /** The moment the page was made for, as ISO 8601. */
  asOf: string;
  /** Of this page. */
  path: string;
  /** Null if a step failed and the event couldn't be loaded either. */
  found: AdminEvent | null;
  /** What became of the last step. */
  notice: AdminNotice | null;
  /** An answer is on its way, so nothing can be sent again. */
  waiting: boolean;
}) {
  const told = notice && (
    <div className="mx-4 mt-4">
      <Notice autoFocus>{adminNotices[notice]}</Notice>
    </div>
  );

  return (
    <main className="mx-auto max-w-xl pb-8 wrap-anywhere">
      {told}
      {found ? (
        <>
          <About found={found} />
          {/* With its ID it would link to calendar files, which a hidden event
              doesn't have. */}
          <EventDetailsView
            event={{ ...found.event, eventId: undefined }}
            asOf={asOf}
            isPreview
            publicId={found.event.eventId}
          />
          <div className="px-4">
            <Steps found={found} waiting={waiting} />
          </div>
        </>
      ) : (
        <div className="px-4 pt-6">
          <h1 className="text-2xl font-bold">{adminTexts.eventTitle}</h1>
          <NotLoaded path={path} />
        </div>
      )}
      <a href="/admin" className="mx-4 mt-8 inline-block py-2 underline">
        {adminTexts.backToAdmin}
      </a>
    </main>
  );
}

/** The box above the event: where it stands and where it comes from. */
function About({ found }: { found: AdminEvent }) {
  const { state, isPublished, source, contactEmail, isSenderBlocked } = found;
  return (
    <section
      aria-labelledby="about-heading"
      className="m-4 rounded-2xl bg-tile-sun p-4"
    >
      <h2 id="about-heading" className="text-xl font-bold">
        {adminTexts.state}: {adminStates[state]}
      </h2>
      {source !== null && (
        <p className="mt-2">
          {adminTexts.source}: {formatSource(source)}
        </p>
      )}
      {contactEmail && (
        <p className="mt-2">
          {adminTexts.sender}:{" "}
          <a href={mailto(contactEmail)} className="font-bold underline">
            {contactEmail}
          </a>
        </p>
      )}
      {isSenderBlocked && (
        <p className="mt-2">
          {adminTexts.isBlocked}
        </p>
      )}
      {isPublished && state !== "sourceOff" && (
        <a
          href={`/events/${found.event.eventId}`}
          className="mt-1 inline-block py-2 font-bold underline"
        >
          {adminTexts.toPage}
        </a>
      )}
    </section>
  );
}

function Steps({ found, waiting }: { found: AdminEvent; waiting: boolean }) {
  const { isPublished, canShow, contactEmail, isSenderBlocked } = found;
  return (
    <>
      {isPublished && (
        <Step
          id="hide"
          heading={adminTexts.hideHeading}
          details={adminTexts.hideDetails}
          button={adminTexts.hide}
          isMain
          waiting={waiting}
        />
      )}
      {canShow && (
        <Step
          id="show"
          heading={adminTexts.showHeading}
          details={adminTexts.showDetails}
          button={adminTexts.show}
          isMain
          waiting={waiting}
        />
      )}
      {contactEmail && !isSenderBlocked && (
        <Step
          id="block"
          heading={adminTexts.blockHeading}
          details={adminTexts.blockDetails}
          button={adminTexts.block}
          waiting={waiting}
        >
          <label className={tickBoxLook(false)}>
            <input
              type="checkbox"
              name="hide-events"
              value="yes"
              className={TICK_BOX}
            />
            {adminTexts.blockAlsoHide}
          </label>
        </Step>
      )}
    </>
  );
}

/** One step with a form of its own. `id` is also what the form sends. */
function Step({
  id,
  heading,
  details,
  button,
  isMain = false,
  waiting,
  children,
}: {
  id: string;
  heading: string;
  details: string;
  button: string;
  isMain?: boolean;
  waiting: boolean;
  children?: ReactNode;
}) {
  return (
    <Part isOnAdminPage id={id} heading={heading} details={details}>
      {/* The focus goes to the notice, so the page needn't go to its top. */}
      <Form method="post" preventScrollReset className="mt-3 grid gap-4">
        {children}
        <button
          type="submit"
          name="intent"
          value={id}
          disabled={waiting}
          className={isMain ? MAIN_BUTTON : OTHER_BUTTON}
        >
          {button}
        </button>
      </Form>
    </Part>
  );
}
