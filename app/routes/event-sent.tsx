import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { useScriptsRun } from "../lib/use-scripts-run";
import { texts } from "../texts/bg";

export { ErrorPage as ErrorBoundary } from "./error-page";

/**
 * Where a sender goes after sending an event. It knows nothing about the event,
 * so it can be reloaded or opened by anyone.
 */
export default function EventSent() {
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
