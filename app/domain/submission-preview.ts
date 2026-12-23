import type { EventDetails } from "./event-details";
import type { Submission } from "./submission";

/** An event that isn't stored yet, so it has no ID. */
export type EventPreview = Omit<EventDetails, "eventId">;

/** The event as its page will show it, with its dates from the earliest. */
export function previewOf(submission: Submission): EventPreview {
  const performances = submission.performances
    .map(({ starts_at, ends_at }) => ({ startsAt: starts_at, endsAt: ends_at }))
    // Moments in UTC, all written the same way, are in order as texts too.
    .sort((a, b) => (a.startsAt < b.startsAt ? -1 : 1));

  return {
    title: submission.title,
    category: submission.category,
    description: submission.description,
    venue: submission.venue,
    address: submission.address,
    area: submission.area,
    ageMin: submission.age_min,
    ageMax: submission.age_max,
    priceMin: submission.price_min,
    priceMax: submission.price_max,
    organiser: submission.organiser,
    organiserUrl: submission.organiser_url,
    performances,
    lastPerformance: performances.at(-1) ?? null,
    lastCheckedOn: null,
  };
}
