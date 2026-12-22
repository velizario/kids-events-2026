import type { EventPerformance } from "../domain/event-card";
import { groupPerformancesByDay } from "../domain/event-details";
import { formatDay, texts } from "../texts/bg";
import { EventTimes } from "./event-times";

/** When an event can still be visited, or when it last could. */
export function EventDates({
  performances,
  lastPerformance,
  asOf,
}: {
  /** Those that remain. */
  performances: EventPerformance[];
  lastPerformance: EventPerformance | null;
  /** The moment the page was made for, as ISO 8601. */
  asOf: string;
}) {
  if (performances.length > 0) {
    return <Days performances={performances} asOf={asOf} />;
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
}: {
  performances: EventPerformance[];
  asOf: string;
}) {
  return (
    <div className="space-y-2">
      {groupPerformancesByDay(performances).map((day) => (
        <div key={day.day}>
          <h3 className="font-bold">{formatDay(day.day, asOf)}</h3>
          <p>
            <EventTimes performances={day.performances} />
          </p>
        </div>
      ))}
    </div>
  );
}
