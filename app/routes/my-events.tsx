import { data, redirect, useNavigation } from "react-router";

import { MyEventsView } from "../components/my-events";
import { requireAccounts } from "../lib/accounts-setting.server";
import { isAdmin } from "../lib/admin.server";
import { loadMyEvents } from "../lib/organiser-account.server";
import {
  requireOrganiser,
  withOrganiser,
} from "../lib/organiser-session.server";
import { useHeadingFocus } from "../lib/use-focus";
import { accountTexts } from "../texts/accounts-bg";
import { texts } from "../texts/bg";
import type { Route } from "./+types/my-events";

export { ErrorPage as ErrorBoundary } from "./error-page";

export const middleware: Route.MiddlewareFunction[] = [withOrganiser];

export async function loader({ request, context }: Route.LoaderArgs) {
  requireAccounts();
  const { organiser, session } = requireOrganiser(context);
  const [events, showsAdmin] = await Promise.all([
    loadMyEvents(request, organiser),
    isAdmin(request, organiser),
  ]);
  if (events === "signedOut") {
    session.end();
    throw redirect("/sign-in");
  }
  if (events === "failed") throw data(null, { status: 503 });
  return {
    asOf: new Date().toISOString(),
    email: organiser.email,
    events,
    showsAdmin,
  };
}

export default function MyEvents({ loaderData }: Route.ComponentProps) {
  const headingRef = useHeadingFocus();
  const waiting = useNavigation().state !== "idle";

  return (
    <>
      <title>{`${accountTexts.myEventsTitle} | ${texts.siteName}`}</title>
      <MyEventsView {...loaderData} headingRef={headingRef} waiting={waiting} />
    </>
  );
}
