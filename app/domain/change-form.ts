import { type EventDetails, sofiaDay } from "./event-details";
import { AREA_NAMES, AREAS } from "./event-filters";
import { sofiaTime } from "./moment";
import { EMPTY_ROW, type SubmissionForm } from "./submission";

/**
 * The form for sending events, filled in with one that is public. Dates that
 * have begun by `now` are left out: the form takes only coming ones.
 */
export function formOfEvent(
  event: EventDetails,
  contactEmail: string,
  now: Date,
): SubmissionForm {
  const { priceMin, priceMax } = event;
  const isFree = priceMin === 0 && priceMax === 0;
  const dates = event.performances
    .filter(({ startsAt }) => new Date(startsAt) > now)
    .map(({ startsAt, endsAt }) => ({
      day: sofiaDay(startsAt),
      start: sofiaTime(startsAt),
      end: endsAt === null ? "" : sofiaTime(endsAt),
    }));
  return {
    title: event.title,
    category: event.category,
    description: event.description ?? "",
    venue: event.venue ?? "",
    address: event.address ?? "",
    area: AREAS.find((area) => AREA_NAMES[area] === event.area) ?? "",
    ageMin: text(event.ageMin),
    ageMax: text(event.ageMax),
    free: isFree,
    priceMin: isFree ? "" : text(priceMin),
    // One price is stored as both.
    priceMax: priceMax === priceMin ? "" : text(priceMax),
    organiser: event.organiser ?? "",
    organiserUrl: event.organiserUrl ?? "",
    contactEmail,
    dates: dates.length > 0 ? dates : [EMPTY_ROW],
  };
}

function text(value: number | null): string {
  return value === null ? "" : String(value);
}
