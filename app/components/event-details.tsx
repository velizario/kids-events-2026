import type { ReactNode, Ref } from "react";

import type { EventDetails } from "../domain/event-details";
import type { EventPreview } from "../domain/submission-preview";
import {
  formatAges,
  formatLastCheck,
  formatOrganiser,
  formatPrice,
  texts,
} from "../texts/bg";
import { EventDates } from "./event-dates";
import { EventPicture } from "./event-picture";

/** Everything about one event, as its own page shows it or will show it. */
export function EventDetailsView({
  event,
  asOf,
  titleRef,
  share,
}: {
  /** A preview has no ID yet. */
  event: EventPreview & Partial<Pick<EventDetails, "eventId">>;
  /** The moment the page was made for, as ISO 8601. */
  asOf: string;
  /** For moving the focus to the title. */
  titleRef?: Ref<HTMLHeadingElement>;
  /** How to pass the event on, below its details. */
  share?: ReactNode;
}) {
  return (
    <article className="wrap-anywhere">
      <EventPicture category={event.category} size="h-40 text-7xl" />
      <div className="px-4 py-4">
        <h1
          ref={titleRef}
          tabIndex={-1}
          className="text-2xl font-bold outline-hidden"
        >
          {event.title}
        </h1>
        <p className="mt-1 text-muted first-letter:uppercase">
          {formatAges(event.ageMin, event.ageMax)}
        </p>

        <div className="mt-4 divide-y divide-line rounded-2xl border border-line bg-white px-4">
          <section className="py-3">
            <h2 className="sr-only">{texts.datesHeading}</h2>
            <EventDates
              eventId={event.eventId}
              performances={event.performances}
              lastPerformance={event.lastPerformance}
              asOf={asOf}
            />
          </section>
          <section className="divide-y divide-line">
            <h2 className="sr-only">{texts.practicalHeading}</h2>
            <Place event={event} />
            <p className="py-3 font-bold first-letter:uppercase">
              {formatPrice(event.priceMin, event.priceMax)}
            </p>
            <p className="py-3 first-letter:uppercase">
              {formatOrganiser(event.organiser)}
            </p>
          </section>
        </div>

        <section className="mt-4">
          <h2 className="sr-only">{texts.descriptionHeading}</h2>
          {event.description === null ? (
            <p className="first-letter:uppercase">
              {texts.descriptionNotStated}
            </p>
          ) : (
            <p className="whitespace-pre-line">{event.description}</p>
          )}
        </section>
        {share}
        {event.lastCheckedOn !== null && (
          <p className="mt-2 text-center text-muted">
            {formatLastCheck(event.lastCheckedOn, asOf)}
          </p>
        )}
      </div>
      {event.organiserUrl !== null && (
        <OrganiserLink address={event.organiserUrl} />
      )}
    </article>
  );
}

function directionsUrl(address: string): string {
  const destination = encodeURIComponent(`${address}, ${texts.city}`);
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
}

function Place({ event }: { event: EventPreview }) {
  return (
    <div className="py-3">
      <p
        className={
          event.venue === null
            ? "font-bold first-letter:uppercase"
            : "font-bold"
        }
      >
        {event.venue ?? texts.venueNotStated}
      </p>
      <p className={event.address === null ? "first-letter:uppercase" : ""}>
        {event.address ?? texts.addressNotStated}
        {" · "}
        {event.area ?? texts.areaNotStated}
      </p>
      {event.address !== null && (
        <a
          href={directionsUrl(event.address)}
          className="inline-block py-1 underline"
        >
          {texts.directions}
        </a>
      )}
    </div>
  );
}

/** Stays at the bottom of the screen, and below the text once it is reached. */
function OrganiserLink({ address }: { address: string }) {
  return (
    <div className="sticky bottom-0 bg-cream px-4 pt-3 pb-4">
      <a
        href={address}
        className="block rounded-2xl bg-action px-4 py-3 text-center font-bold text-white"
      >
        {texts.toOrganiser}
      </a>
    </div>
  );
}
