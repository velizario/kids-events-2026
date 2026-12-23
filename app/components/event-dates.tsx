import type { EventPerformance } from "../domain/event-card";
import { groupPerformancesByDay } from "../domain/event-details";
import {
  formatAddToCalendarAt,
  formatDay,
  formatTime,
  texts,
} from "../texts/bg";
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
      <Days performances={performances} asOf={asOf} calendarOf={eventId} />
    );
  }

  return (
    <>
      <p className="font-bold">{texts.noUpcomingDates}</p>
      {lastPerformance && (
        <>
          <p className="mt-2 text-muted">{texts.lastDate}</p>
          <Days performances={[lastPerformance]} asOf={asOf} />
        </>
      )}
    </>
  );
}

function Days({
  performances,
  asOf,
  calendarOf,
}: {
  performances: EventPerformance[];
  asOf: string;
  /** The event's ID, if these can still be added to a calendar. */
  calendarOf?: string;
}) {
  return (
    <div className="space-y-2">
      {groupPerformancesByDay(performances).map((day) => (
        <div key={day.day}>
          <h3 className="font-bold">{formatDay(day.day, asOf)}</h3>
          <p>
            <EventTimes performances={day.performances} />
          </p>
          {calendarOf !== undefined && (
            <CalendarLinks
              eventId={calendarOf}
              performances={day.performances}
              day={formatDay(day.day, asOf)}
            />
          )}
        </div>
      ))}
    </div>
  );
}

/** A link for each performance of one day to its calendar file. */
function CalendarLinks({
  eventId,
  performances,
  day,
}: {
  eventId: string;
  performances: EventPerformance[];
  /** The day's heading, to name the links with. */
  day: string;
}) {
  const several = performances.length > 1;
  return (
    <ul>
      {performances.map(({ startsAt }) => {
        const time = formatTime(startsAt);
        const start = encodeURIComponent(startsAt);
        return (
          <li key={startsAt}>
            {/* A plain link: the browser itself has to open the file. */}
            <a
              href={`/events/${eventId}/calendar.ics?start=${start}`}
              className="inline-block py-1 underline"
            >
              {several ? formatAddToCalendarAt(time) : texts.addToCalendar}
              {/* Says which date it is where the headings aren't heard. */}
              <span className="sr-only">
                : {day}
                {!several && `, ${time}`}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
