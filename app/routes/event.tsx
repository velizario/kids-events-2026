import { useEffect, useRef, type MouseEvent } from "react";
import {
  data,
  useLocation,
  useNavigate,
  useNavigationType,
} from "react-router";

import { EventDetailsView } from "../components/event-details";
import { ShareEvent } from "../components/share-event";
import { loadEventDetails } from "../lib/event-details.server";
import { isFromList, opensHere } from "../lib/opened-from-list";
import { useShare } from "../lib/use-share";
import { texts } from "../texts/bg";
import type { Route } from "./+types/event";

export { ErrorPage as ErrorBoundary } from "./error-page";

export function meta({ loaderData }: Route.MetaArgs) {
  // Without an event the error page has its own title.
  if (!loaderData) return [];

  const { event } = loaderData;
  const title = `${event.title} | ${texts.siteName}`;
  const description = event.description ?? texts.siteDescription;
  return [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
  ];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const asOf = new Date();
  const loaded = await loadEventDetails(request, params.eventId, asOf);
  if (loaded.status === "notFound") throw data(null, { status: 404 });
  if (loaded.status === "failed") throw data(null, { status: 503 });

  return { event: loaded.event, asOf: asOf.toISOString() };
}

export default function Event({ loaderData }: Route.ComponentProps) {
  const { result, attempt, share } = useShare(loaderData.event.title);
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
    <main className="mx-auto max-w-xl [&_a]:scroll-mb-24 [&_button]:scroll-mb-24">
      <a
        href="/"
        onClick={handleToList}
        className="mx-4 my-2 inline-block py-2 underline"
      >
        {texts.backToList}
      </a>
      <EventDetailsView
        event={loaderData.event}
        asOf={loaderData.asOf}
        titleRef={titleRef}
        share={
          <ShareEvent result={result} attempt={attempt} onShare={share} />
        }
      />
    </main>
  );
}
