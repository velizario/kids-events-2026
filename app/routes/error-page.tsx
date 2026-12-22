import { useEffect, useRef, useState } from "react";
import { isRouteErrorResponse } from "react-router";

import { useScriptsRun } from "../lib/use-scripts-run";
import { texts } from "../texts/bg";

/**
 * What a visitor sees instead of a page that isn't there or can't be shown.
 * A page that links lead to exports it as its own `ErrorBoundary`: the one in
 * `root.tsx` makes the browser build the whole document again.
 */
export function ErrorPage({ error }: { error: unknown }) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const title = notFound ? texts.notFoundTitle : texts.errorTitle;
  const stack =
    import.meta.env.DEV && error instanceof Error ? error.stack : undefined;
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Scripts don't run yet at the first render of a page from the server.
  const [openedInPlace] = useState(useScriptsRun());

  useEffect(() => {
    // The browser announces no new page when the site changes it by itself.
    if (openedInPlace) titleRef.current?.focus({ preventScroll: true });
  }, [openedInPlace]);

  return (
    <main className="mx-auto max-w-xl p-6">
      <title>{`${title} | ${texts.siteName}`}</title>
      <h1
        ref={titleRef}
        tabIndex={-1}
        className="text-3xl font-bold outline-hidden"
      >
        {title}
      </h1>
      <p className="mt-2">
        {notFound ? texts.notFoundDetails : texts.errorDetails}
      </p>
      <a href="/" className="mt-4 inline-block py-2 underline">
        {texts.backToHome}
      </a>
      {stack && <pre className="mt-4 overflow-x-auto">{stack}</pre>}
    </main>
  );
}
