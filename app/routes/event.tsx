import { data } from "react-router";

import { EventDetailsView } from "../components/event-details";
import { ShareEvent } from "../components/share-event";
import { loadEventDetails } from "../lib/event-details.server";
import { useShare } from "../lib/use-share";
import { texts } from "../texts/bg";
import type { Route } from "./+types/event";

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

  return (
    // What gets the focus must not end up behind the organiser's button.
    <main className="mx-auto max-w-xl [&_a]:scroll-mb-24 [&_button]:scroll-mb-24">
      <a href="/" className="mx-4 my-2 inline-block py-2 underline">
        {texts.backToList}
      </a>
      <EventDetailsView
        event={loaderData.event}
        asOf={loaderData.asOf}
        share={
          <ShareEvent result={result} attempt={attempt} onShare={share} />
        }
      />
    </main>
  );
}
