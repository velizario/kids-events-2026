import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import type { Route } from "./+types/root";
import { texts } from "./texts/bg";
import "./app.css";

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bg">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const stack =
    import.meta.env.DEV && error instanceof Error ? error.stack : undefined;

  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-3xl font-bold">
        {notFound ? texts.notFoundTitle : texts.errorTitle}
      </h1>
      <p className="mt-2">
        {notFound ? texts.notFoundDetails : texts.errorDetails}
      </p>
      {stack && <pre className="mt-4 overflow-x-auto">{stack}</pre>}
    </main>
  );
}
