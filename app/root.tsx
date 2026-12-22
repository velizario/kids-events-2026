import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useNavigation,
} from "react-router";

import { LoadingBar } from "./components/loading-bar";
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
        {/* A landmark, so screen readers can also jump to it. */}
        <header>
          <p className="bg-tile-sun px-4 py-2 text-center font-bold">
            {texts.trialNotice}
          </p>
        </header>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  const navigation = useNavigation();

  return (
    <>
      <LoadingBar loading={navigation.state !== "idle"} />
      <Outlet />
    </>
  );
}

export { ErrorPage as ErrorBoundary } from "./routes/error-page";
