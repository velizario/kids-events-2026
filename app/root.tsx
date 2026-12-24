import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useNavigation,
} from "react-router";

import { LoadingBar } from "./components/loading-bar";
import { hasAccounts } from "./lib/accounts-setting.server";
import type { Route } from "./+types/root";
import "./app.css";

export function loader({ request }: Route.LoaderArgs) {
  return { hasAccounts: hasAccounts(), origin: new URL(request.url).origin };
}

/** Neither a setting nor the site's address changes while a page is open. */
export function shouldRevalidate() {
  return false;
}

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
  const navigation = useNavigation();

  return (
    <>
      <LoadingBar loading={navigation.state !== "idle"} />
      <Outlet />
    </>
  );
}

export { ErrorPage as ErrorBoundary } from "./routes/error-page";
