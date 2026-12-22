import { isRouteErrorResponse } from "react-router";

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

  return (
    <main className="mx-auto max-w-xl p-6">
      <title>{`${title} | ${texts.siteName}`}</title>
      <h1 className="text-3xl font-bold">{title}</h1>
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
