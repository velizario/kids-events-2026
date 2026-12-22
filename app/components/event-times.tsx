import { Fragment } from "react";

import type { EventPerformance } from "../domain/event-card";
import { formatTime } from "../texts/bg";

function Time({ moment }: { moment: string }) {
  return <time dateTime={moment}>{formatTime(moment)}</time>;
}

export function EventTimes({
  performances,
}: {
  performances: EventPerformance[];
}) {
  return performances.map(({ startsAt, endsAt }, index) => (
    <Fragment key={startsAt}>
      {index > 0 && ", "}
      <span className="whitespace-nowrap">
        <Time moment={startsAt} />
        {endsAt !== null && (
          <>
            –<Time moment={endsAt} />
          </>
        )}
      </span>
    </Fragment>
  ));
}
