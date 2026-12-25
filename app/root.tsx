import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useMatches,
  useNavigation,
} from "react-router";

import { LoadingBar } from "./components/loading-bar";
import { SiteHeader } from "./components/site-header";
import { hasAccounts } from "./lib/accounts-setting.server";
import type { Route } from "./+types/root";
import "./app.css";
import headingFont from "./fonts/sofia-sans-extra-condensed-cyrillic.woff2?url";

/** The largest text of a page, so its font is asked for before the styles. */
export const links: Route.LinksFunction = () => [
  {
    rel: "preload",
    href: headingFont,
    as: "font",
    type: "font/woff2",
    // Fonts are always asked for like this; without it they'd be loaded twice.
    crossOrigin: "anonymous",
  },
];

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

/** Following the site's name in the same tab would lose a typed event. */
const PAGES_WITH_EVENT_FORM = ["routes/submit-event", "routes/change-event"];
/** From 68rem they are as wide as the home page. */
const WIDE_PAGES = [
  "routes/event",
  ...PAGES_WITH_EVENT_FORM,
  "routes/my-events",
  "routes/my-event",
  "routes/sign-in",
  "routes/delete-account",
  "routes/admin",
  "routes/admin-event",
  "routes/review-event",
];

export default function App() {
  const navigation = useNavigation();
  // The home page has an opening of its own, and its error page a header.
  const match = useMatches().at(-1);
  const pageId = match?.id ?? "";
  const isHome = pageId === "routes/home";
  // Without its data the page shows an error, which is narrow.
  const isWide =
    WIDE_PAGES.includes(pageId) && match?.loaderData !== undefined;

  return (
    <>
      <LoadingBar loading={navigation.state !== "idle"} />
      {!isHome && (
        <SiteHeader
          inNewTab={PAGES_WITH_EVENT_FORM.includes(pageId)}
          isWide={isWide}
        />
      )}
      <Outlet />
    </>
  );
}

export { ErrorPageWithHeader as ErrorBoundary } from "./routes/error-page";
