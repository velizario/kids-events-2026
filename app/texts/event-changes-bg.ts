import type { EventPerformance } from "../domain/event-card";
import { groupPerformancesByDay } from "../domain/event-details";
import type { EventPreview } from "../domain/submission-preview";
import {
  categoryNames,
  fieldLabels,
  formatAges,
  formatDay,
  formatPrice,
  formatTime,
} from "./bg";

/** A detail that a change of an event makes different, in words. */
export type EventChange = {
  /** Dates are on a line each. */
  detail: "dates" | "description" | "other";
  label: string;
  before: string;
  after: string;
};

const NOT_STATED = "не е посочено";

/** What differs between the public version of an event and a sent one. */
export function eventChanges(
  before: EventPreview,
  after: EventPreview,
): EventChange[] {
  const old = inWords(before);
  return inWords(after).flatMap(({ detail, label, value }, at) =>
    value === old[at].value
      ? []
      : [
          {
            detail,
            label,
            before: old[at].value ?? NOT_STATED,
            after: value ?? NOT_STATED,
          },
        ],
  );
}

function inWords(event: EventPreview) {
  const { ageMin, ageMax, priceMin, priceMax } = event;
  const row = (
    label: string,
    value: string | null,
    detail: EventChange["detail"] = "other",
  ) => ({ detail, label, value });
  return [
    row(fieldLabels.title, event.title),
    row(fieldLabels.category, categoryNames[event.category]),
    row(
      fieldLabels.dates,
      formatDates(event.performances).join("\n") || null,
      "dates",
    ),
    row(fieldLabels.venue, event.venue),
    row(fieldLabels.address, event.address),
    row(fieldLabels.area, event.area),
    row(
      "Възраст",
      ageMin === null && ageMax === null ? null : formatAges(ageMin, ageMax),
    ),
    row("Цена", priceMin === null ? null : formatPrice(priceMin, priceMax)),
    row(fieldLabels.organiser, event.organiser),
    row(fieldLabels.organiserUrl, event.organiserUrl),
    row(fieldLabels.description, event.description, "description"),
  ];
}

/** Each day with its times, always with the year. */
export function formatDates(performances: EventPerformance[]): string[] {
  return groupPerformancesByDay(performances).map(
    ({ day, performances: onDay }) =>
      `${formatDay(day, null)}, ${onDay.map(formatTimes).join(", ")}`,
  );
}

function formatTimes({ startsAt, endsAt }: EventPerformance): string {
  const start = formatTime(startsAt);
  return endsAt === null ? start : `${start}–${formatTime(endsAt)}`;
}
