import type { EventPerformance } from "../domain/event-card";
import {
  groupPerformancesByDay,
  type PerformanceDay,
} from "../domain/event-details";
import { formatDay, formatTime, texts } from "../texts/bg";
import { CalendarPage } from "./calendar-page";
import { EventTimes } from "./event-times";

/** When an event can still be visited, or when it last could. */
export function EventDates({
  eventId,
  performances,
  lastPerformance,
  asOf,
}: {
  /** Without it, as in a preview, there are no links to calendar files. */
  eventId?: string;
  /** Those that remain. */
  performances: EventPerformance[];
  lastPerformance: EventPerformance | null;
  /** The moment the page was made for, as ISO 8601. */
  asOf: string;
}) {
  if (performances.length > 0) {
    return (
      <Days
        days={groupPerformancesByDay(performances)}
        asOf={asOf}
        calendarOf={eventId}
      />
    );
  }

  return (
    <>
      <p className="text-lg font-bold">{texts.noUpcomingDates}</p>
      {lastPerformance && (
        <>
          <p className="mt-2 mb-3 text-muted">{texts.lastDate}</p>
          <Days days={groupPerformancesByDay([lastPerformance])} asOf={asOf} />
        </>
      )}
    </>
  );
}

/** One day under another, each with its hours beside it. */
function Days({
  days,
  asOf,
  calendarOf,
}: {
  days: PerformanceDay[];
  asOf: string;
  /** The event's ID, if these can still be added to a calendar. */
  calendarOf?: string;
}) {
  return (
    <div className="divide-y divide-ink/12">
      {days.map(({ day, performances }) => (
        <div
          key={day}
          className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5.5 pt-5.5 pb-6 first:pt-2"
        >
          <CalendarPage
            level="h3"
            size="small"
            className="relative"
            day={day}
            asOf={asOf}
          />
          {/* Safari doesn't announce a list without bullets unless it has the role. */}
          <ul role="list">
            {performances.map((performance) => (
              <li
                key={performance.startsAt}
                // Where both don't fit, the link goes below the hour.
                className="flex flex-wrap items-center justify-between gap-x-3.5"
              >
                <p className="py-1.5 text-xl/8 font-semibold whitespace-nowrap">
                  <EventTimes performances={[performance]} />{" "}
                  <span className="text-[1.0625rem] font-normal">
                    {texts.hourMark}
                  </span>
                </p>
                {calendarOf !== undefined && (
                  <CalendarLink
                    eventId={calendarOf}
                    startsAt={performance.startsAt}
                    day={formatDay(day, asOf)}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** A link from one performance to its calendar file. */
function CalendarLink({
  eventId,
  startsAt,
  day,
}: {
  eventId: string;
  startsAt: string;
  /** The day's heading, to name the link with. */
  day: string;
}) {
  return (
    // A plain link: the browser itself has to open the file.
    <a
      href={`/events/${eventId}/calendar.ics?start=${encodeURIComponent(startsAt)}`}
      className="ml-auto py-1.5 leading-8 underline"
    >
      {texts.toCalendar}
      {/* Says which one it is where the headings aren't heard. */}
      <span className="sr-only">
        : {day}, {formatTime(startsAt)}
      </span>
    </a>
  );
}
