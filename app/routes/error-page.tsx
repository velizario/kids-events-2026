import { useEffect, useRef, useState } from "react";
import { isRouteErrorResponse } from "react-router";

import { SiteHeader } from "../components/site-header";
import { useScriptsRun } from "../lib/use-scripts-run";
import { texts } from "../texts/bg";

const NOT_FOUND = {
  title: texts.notFoundTitle,
  details: texts.notFoundDetails,
  href: "/",
  link: texts.backToHome,
};
/** Only the form for sending an event refuses a request for its size. */
const TOO_LARGE = {
  title: texts.tooLargeTitle,
  details: texts.tooLargeDetails,
  href: "/submit-event",
  link: texts.backToForm,
};
const FAILED = {
  title: texts.errorTitle,
  details: texts.errorDetails,
  href: "/",
  link: texts.backToHome,
};

/** For where `App` shows no header: in its own place, and on the home page. */
export function ErrorPageWithHeader({ error }: { error: unknown }) {
  return (
    <>
      <SiteHeader />
      <ErrorPage error={error} />
    </>
  );
}

/**
 * What a visitor sees instead of a page that isn't there or can't be shown.
 * A page that links lead to exports it as its own `ErrorBoundary`: the one in
 * `root.tsx` makes the browser build the whole document again.
 */
export function ErrorPage({ error }: { error: unknown }) {
  const status = isRouteErrorResponse(error) ? error.status : null;
  const { title, details, href, link } =
    status === 404 ? NOT_FOUND : status === 413 ? TOO_LARGE : FAILED;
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
      <p className="mt-2">{details}</p>
      <a href={href} className="mt-4 inline-block py-2 underline">
        {link}
      </a>
      {stack && <pre className="mt-4 overflow-x-auto">{stack}</pre>}
    </main>
  );
}
