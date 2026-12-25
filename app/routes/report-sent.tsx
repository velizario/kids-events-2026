import { data } from "react-router";

import { MAIN_BUTTON, OTHER_BUTTON } from "../components/buttons";
import { Confirmation } from "../components/confirmation";
import { isEventId } from "../domain/event-id";
import star from "../drawings/other-star.svg";
import { useHeadingFocus } from "../lib/use-focus";
import { texts } from "../texts/bg";
import { reportTexts } from "../texts/report-bg";
import type { Route } from "./+types/report-sent";

export { ErrorPage as ErrorBoundary } from "./error-page";

export function loader({ params }: Route.LoaderArgs) {
  if (!isEventId(params.eventId)) throw data(null, { status: 404 });
  return null;
}

/** After a report. It knows nothing about it, so anyone can open it. */
export default function ReportSent({ params }: Route.ComponentProps) {
  const titleRef = useHeadingFocus();
  return (
    <>
      <title>{`${reportTexts.sentTitle} | ${texts.siteName}`}</title>
      <Confirmation
        drawing={star}
        heading={reportTexts.sentTitle}
        headingRef={titleRef}
        waysOn={
          <>
            <a href={`/events/${params.eventId}`} className={MAIN_BUTTON}>
              {reportTexts.backToEvent}
            </a>
            <a href="/" className={OTHER_BUTTON}>
              {texts.backToList}
            </a>
          </>
        }
      >
        <p className="mt-2">{reportTexts.sentDetails}</p>
      </Confirmation>
    </>
  );
}
