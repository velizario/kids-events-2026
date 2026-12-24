import type { EventPerformance } from "./event-card";
import type { EventDetails } from "./event-details";

const CONTEXT = "https://schema.org";

/**
 * An event's facts for search engines, as schema.org describes them: one entry
 * for each remaining performance. What isn't stated is left out.
 */
export function eventMarkup(
  event: EventDetails,
  url: string,
  city: string,
): Record<string, unknown>[] {
  const { title, description, organiser, organiserUrl } = event;
  const facts = {
    url,
    description: description ?? undefined,
    typicalAgeRange: ages(event),
    location: place(event, city),
    organizer: organiser
      ? defined({
          "@type": "Organization",
          name: organiser,
          url: organiserUrl ?? undefined,
        })
      : undefined,
    offers: price(event),
    eventStatus: event.isCancelled ? `${CONTEXT}/EventCancelled` : undefined,
  };
  return event.performances.map(({ startsAt, endsAt }: EventPerformance) =>
    defined({
      "@context": CONTEXT,
      "@type": "Event",
      name: title,
      startDate: inSofia(startsAt),
      endDate: endsAt === null ? undefined : inSofia(endsAt),
      ...facts,
    }),
  );
}

function defined(facts: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(facts).filter(([, value]) => value !== undefined),
  );
}

function ages({ ageMin, ageMax }: EventDetails): string | undefined {
  if (ageMin === null && ageMax === null) return undefined;
  if (ageMin === ageMax) return String(ageMin);
  return `${ageMin ?? 0}-${ageMax ?? ""}`;
}

function place({ venue, address }: EventDetails, city: string) {
  if (venue === null && address === null) return undefined;
  return defined({
    "@type": "Place",
    name: venue ?? address,
    address:
      address === null
        ? undefined
        : {
            "@type": "PostalAddress",
            streetAddress: address,
            addressLocality: city,
            addressCountry: "BG",
          },
  });
}

/** A highest price never comes without a lowest one. */
function price({ priceMin, priceMax, organiserUrl }: EventDetails) {
  if (priceMin === null) return undefined;
  const amounts =
    priceMin === priceMax
      ? { "@type": "Offer", price: priceMin }
      : {
          "@type": "AggregateOffer",
          lowPrice: priceMin,
          highPrice: priceMax ?? undefined,
        };
  return defined({
    ...amounts,
    priceCurrency: "EUR",
    url: organiserUrl ?? undefined,
  });
}

const sofiaClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Sofia",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZoneName: "longOffset",
});

/** A moment as Sofia's clocks show it, like 2027-01-09T10:30:00+02:00. */
function inSofia(moment: string): string {
  const parts = sofiaClock.formatToParts(new Date(moment));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((one) => one.type === type)!.value;
  const day = `${part("year")}-${part("month")}-${part("day")}`;
  const time = `${part("hour")}:${part("minute")}:${part("second")}`;
  return `${day}T${time}${part("timeZoneName").replace("GMT", "")}`;
}
