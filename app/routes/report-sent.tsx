import { data } from "react-router";

import { isEventId } from "../domain/event-id";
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
    <main className="mx-auto max-w-xl p-6">
      <title>{`${reportTexts.sentTitle} | ${texts.siteName}`}</title>
      <h1
        ref={titleRef}
        tabIndex={-1}
        className="text-3xl font-bold outline-hidden"
      >
        {reportTexts.sentTitle}
      </h1>
      <p className="mt-2">{reportTexts.sentDetails}</p>
      <div className="mt-4 flex flex-col items-start gap-2">
        <a href={`/events/${params.eventId}`} className="py-2 underline">
          {reportTexts.backToEvent}
        </a>
        <a href="/" className="py-2 underline">
          {texts.backToList}
        </a>
      </div>
    </main>
  );
}
