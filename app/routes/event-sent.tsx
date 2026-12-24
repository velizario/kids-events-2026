import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { emailSettings } from "../lib/email-settings.server";
import { useScriptsRun } from "../lib/use-scripts-run";
import { texts } from "../texts/bg";
import type { Route } from "./+types/event-sent";

export { ErrorPage as ErrorBoundary } from "./error-page";

export function loader() {
  return { sendsEmails: emailSettings() !== null };
}

/**
 * In the browser, so that a lost connection doesn't end on the error page: the
 * event was received by then.
 */
export async function clientLoader({
  serverLoader,
}: Route.ClientLoaderArgs): Promise<{ sendsEmails: boolean }> {
  try {
    return await serverLoader();
  } catch {
    return { sendsEmails: false };
  }
}

/**
 * Where a sender goes after sending an event. It knows nothing about the event,
 * so it can be reloaded or opened by anyone.
 */
export default function EventSent({ loaderData }: Route.ComponentProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Scripts don't run yet at the first render of a page from the server.
  const [openedInPlace] = useState(useScriptsRun());

  useEffect(() => {
    // The browser announces no new page when the site changes it by itself.
    if (openedInPlace) titleRef.current?.focus();
  }, [openedInPlace]);

  return (
    <main className="mx-auto max-w-xl p-6">
      <title>{`${texts.sentTitle} | ${texts.siteName}`}</title>
      <h1
        ref={titleRef}
        tabIndex={-1}
        className="text-3xl font-bold outline-hidden"
      >
        {texts.sentTitle}
      </h1>
      <p className="mt-2">{texts.sentDetails}</p>
      {loaderData.sendsEmails && (
        <p className="mt-2">{texts.resultByEmail}</p>
      )}
      <div className="mt-4 flex flex-col items-start gap-2">
        <Link to="/" className="py-2 underline">
          {texts.backToList}
        </Link>
        <Link to="/submit-event" className="py-2 underline">
          {texts.sendAnother}
        </Link>
      </div>
    </main>
  );
}
