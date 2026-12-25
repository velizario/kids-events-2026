import { useEffect, useRef, type MouseEvent } from "react";
import {
  data,
  useLocation,
  useNavigate,
  useNavigationType,
} from "react-router";

import { eventMarkup } from "../domain/event-markup";
import { EventDetailsView } from "../components/event-details";
import { EVENT_SIDES, EVENT_WIDTH } from "../components/page-sides";
import { ShareEvent } from "../components/share-event";
import { emailSettings } from "../lib/email-settings.server";
import { loadEventDetails } from "../lib/event-details.server";
import { isFromList, opensHere } from "../lib/opened-from-list";
import { PageAddress } from "../lib/page-address";
import { useShare } from "../lib/use-share";
import { formatEventTitle, texts } from "../texts/bg";
import { reportTexts } from "../texts/report-bg";
import { formatEventSummary } from "../texts/event-summary-bg";
import type { Route } from "./+types/event";

export { ErrorPage as ErrorBoundary } from "./error-page";

export function meta({ loaderData }: Route.MetaArgs) {
  // Without an event the error page has its own title.
  if (!loaderData) return [];

  const { event, asOf, url } = loaderData;
  const title = `${formatEventTitle(event)} | ${texts.siteName}`;
  const description = event.description ?? formatEventSummary(event, asOf);
  const markup = eventMarkup(event, url, texts.city);
  return [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:site_name", content: texts.siteName },
    { property: "og:locale", content: "bg_BG" },
    // The router makes sure that no text in it ends the script.
    ...(markup.length > 0 ? [{ "script:ld+json": markup }] : []),
  ];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const asOf = new Date();
  const loaded = await loadEventDetails(request, params.eventId, asOf);
  if (loaded.status === "notFound") throw data(null, { status: 404 });
  if (loaded.status === "failed") throw data(null, { status: 503 });

  const { event } = loaded;
  const url = new URL(`/events/${event.eventId}`, request.url).href;
  return {
    event,
    asOf: asOf.toISOString(),
    url,
    // Without emails nobody would hear of a report.
    canReport: emailSettings() !== null,
  };
}

/** The browser sends it also while it opens the other site. */
function countClick() {
  navigator.sendBeacon?.("/count-click");
}

export default function Event({ loaderData }: Route.ComponentProps) {
  const { result, attempt, share } = useShare(formatEventTitle(loaderData.event));
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { state } = useLocation();
  const navigate = useNavigate();
  // The state outlives a reload, but only following the link is a push.
  const justOpened = useNavigationType() === "PUSH" && isFromList(state);

  useEffect(() => {
    // The browser announces no new page when the site changes it by itself.
    if (justOpened) titleRef.current?.focus({ preventScroll: true });
  }, [justOpened]);

  function handleToList(click: MouseEvent) {
    if (!isFromList(state) || !opensHere(click)) return;
    // The list right behind this page is still at the parent's place.
    click.preventDefault();
    navigate(-1);
  }

  return (
    // What gets the focus must not end up behind the organiser's button.
    <main
      className={`${EVENT_WIDTH} [&_a]:scroll-mb-24 [&_button]:scroll-mb-24 [&_summary]:scroll-mb-24`}
    >
      <PageAddress path={`/events/${loaderData.event.eventId}`} />
      <div className={EVENT_SIDES}>
        <a
          href="/"
          onClick={handleToList}
          className="my-1.5 inline-block py-2 underline"
        >
          {texts.backToList}
        </a>
      </div>
      <EventDetailsView
        event={loaderData.event}
        asOf={loaderData.asOf}
        titleRef={titleRef}
        share={
          <ShareEvent result={result} attempt={attempt} onShare={share} />
        }
        report={
          loaderData.canReport && (
            <p className="text-center min-[68rem]:text-left">
              <a
                href={`/events/${loaderData.event.eventId}/report`}
                className="inline-block py-2 underline"
              >
                {reportTexts.link}
              </a>
            </p>
          )
        }
        onOpenOrganiser={countClick}
      />
    </main>
  );
}
