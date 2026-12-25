import type { ReactNode, Ref } from "react";

import type { EventDetails } from "../domain/event-details";
import { eventColour } from "../domain/list-colours";
import type { EventPreview } from "../domain/submission-preview";
import {
  formatAges,
  formatLastCheck,
  formatOrganiser,
  formatPrice,
  formatUncheckedWarning,
  texts,
} from "../texts/bg";
import { CARD_BACKGROUNDS, CARD_CORNERS } from "./event-card";
import { EventDates } from "./event-dates";
import { EventPicture } from "./event-picture";
import { FactIcon } from "./fact-icon";

/** A title with more characters than this is a little smaller. */
const LONG_TITLE = 40;

/** Everything about one event, as its own page shows it or will show it. */
export function EventDetailsView({
  event,
  asOf,
  titleRef,
  share,
  report,
  onOpenOrganiser,
  isPreview = false,
  publicId,
}: {
  /** A preview has no ID yet. */
  event: EventPreview & Partial<Pick<EventDetails, "eventId">>;
  /** The moment the page was made for, as ISO 8601. */
  asOf: string;
  /** For moving the focus to the title. */
  titleRef?: Ref<HTMLHeadingElement>;
  /** How to pass the event on, below its details. */
  share?: ReactNode;
  /** How to say that something is wrong, at the end of the details. */
  report?: ReactNode;
  /** Somebody follows the link to the organiser. */
  onOpenOrganiser?: () => void;
  /** Shown to be checked: all days are open, and links don't replace the page. */
  isPreview?: boolean;
  /**
   * The ID of the public event, for its drawing and colour, if `event` leaves
   * it out.
   */
  publicId?: string;
}) {
  const publicEventId = event.eventId ?? publicId;
  return (
    <article className="px-4.5 wrap-anywhere">
      {event.isCancelled && (
        <div className="mb-5 rounded-2xl border-2 border-action bg-white p-4">
          <p className="text-xl font-bold">{texts.cancelled}</p>
          <p className="mt-1">{texts.cancelledDetails}</p>
        </div>
      )}
      <div
        className={`p-3.25 pb-6.5 ${CARD_BACKGROUNDS[eventColour(publicEventId)]} ${CARD_CORNERS}`}
      >
        <EventPicture
          category={event.category}
          eventId={publicEventId}
          size="aspect-[1.75] w-full rounded-[0.8125rem] rounded-br-[3.875rem]"
        />
        <div className="px-1.75 pt-4">
          <h1
            ref={titleRef}
            tabIndex={-1}
            className={`outline-hidden ${event.title.length > LONG_TITLE ? "text-[2.125rem]/[0.98]" : "text-[2.5rem]/[0.98]"}`}
          >
            {event.title}
          </h1>
          {/* Not up to the edge, because of the large corner. */}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4.5 gap-y-1 pr-7.5 text-lg font-medium">
            <p className="flex items-center gap-1.5">
              <FactIcon of="person" />
              <span>{formatAges(event.ageMin, event.ageMax)}</span>
            </p>
            <p
              className={
                // As `formatPrice` sees it.
                event.priceMin === null
                  ? "first-letter:uppercase"
                  : "font-heading text-[1.6875rem]/7.5 font-black"
              }
            >
              {formatPrice(event.priceMin, event.priceMax)}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5">
        {event.uncheckedSince && event.performances.length > 0 && (
          <p className="mb-5 rounded-2xl border-2 border-action bg-white p-4 font-bold">
            {formatUncheckedWarning(event.uncheckedSince, asOf)}
          </p>
        )}
        <div className="-mx-4.5 divide-y divide-ink/12 rounded-br-[5rem] bg-day-sky px-5 pt-6 pb-8.5">
          <section>
            <h2 className="sr-only">{texts.datesHeading}</h2>
            <EventDates
              eventId={event.isCancelled ? undefined : event.eventId}
              performances={event.performances}
              lastPerformance={event.lastPerformance}
              asOf={asOf}
              showsAllDays={isPreview}
            />
          </section>
          <section className="grid gap-4 pt-5 text-[1.0625rem]">
            <h2 className="sr-only">{texts.practicalHeading}</h2>
            <Place event={event} isPreview={isPreview} />
            <p className="first-letter:uppercase">
              {formatOrganiser(event.organiser)}
            </p>
          </section>
        </div>
      </div>

      <div className="mt-7">
        <section className="max-w-[60ch] text-lg/[1.6]">
          <h2 className="mb-2 text-[1.875rem]">{texts.descriptionHeading}</h2>
          {event.description === null ? (
            <p className="first-letter:uppercase">
              {texts.descriptionNotStated}
            </p>
          ) : (
            <p className="whitespace-pre-line">{event.description}</p>
          )}
        </section>
        <div className="mt-6 grid gap-3">
          {share}
          {event.lastCheckedOn !== null && (
            <p className="text-center text-muted">
              {formatLastCheck(event.lastCheckedOn, asOf)}
            </p>
          )}
          {report}
        </div>
      </div>
      {event.organiserUrl !== null &&
        (isPreview ? (
          <p className="pt-3 pb-4">
            <OutsideLink address={event.organiserUrl} inNewTab>
              {texts.toOrganiser}
            </OutsideLink>
          </p>
        ) : (
          <OrganiserLink
            address={event.organiserUrl}
            onOpen={onOpenOrganiser}
          />
        ))}
    </article>
  );
}

function directionsUrl(address: string): string {
  const destination = encodeURIComponent(`${address}, ${texts.city}`);
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
}

/** A link to another site, in the text. */
function OutsideLink({
  address,
  inNewTab,
  children,
}: {
  address: string;
  inNewTab: boolean;
  children: string;
}) {
  return (
    <a
      href={address}
      target={inNewTab ? "_blank" : undefined}
      // A page with a preview can have an address that is a secret.
      rel={inNewTab ? "noreferrer" : undefined}
      className="inline-block py-1 underline"
    >
      {children}
      {inNewTab && <span className="sr-only"> ({texts.opensNewTab})</span>}
    </a>
  );
}

function Place({
  event,
  isPreview,
}: {
  event: EventPreview;
  isPreview: boolean;
}) {
  return (
    <div>
      <div className="text-[1.1875rem]">
        <p
          className={
            event.venue === null
              ? "font-bold first-letter:uppercase"
              : "font-bold"
          }
        >
          {event.venue ?? texts.venueNotStated}
        </p>
      </div>
      <p className={event.address === null ? "first-letter:uppercase" : ""}>
        {event.address ?? texts.addressNotStated}
      </p>
      <p className={event.area === null ? "first-letter:uppercase" : ""}>
        {event.area ?? texts.areaNotStated}
      </p>
      {event.address !== null && (
        <OutsideLink
          address={directionsUrl(event.address)}
          inNewTab={isPreview}
        >
          {texts.directions}
        </OutsideLink>
      )}
    </div>
  );
}

/** Stays at the bottom of the screen, and below the text once it is reached. */
function OrganiserLink({
  address,
  onOpen,
}: {
  address: string;
  onOpen?: () => void;
}) {
  return (
    <div className="sticky bottom-0 -mx-4.5 bg-cream px-4.5 pt-3 pb-4">
      <a
        href={address}
        onClick={onOpen}
        className="block rounded-2xl bg-action px-4 py-3 text-center font-bold text-white"
      >
        {texts.toOrganiser}
      </a>
    </div>
  );
}
