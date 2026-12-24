import { redirect } from "react-router";

import { requireAccounts } from "../lib/accounts-setting.server";
import {
  organiserSession,
  withOrganiser,
} from "../lib/organiser-session.server";
import { endSession } from "../lib/sign-in-service.server";
import type { Route } from "./+types/sign-out";

export { ErrorPage as ErrorBoundary } from "./error-page";

export const middleware: Route.MiddlewareFunction[] = [withOrganiser];

/** Opening the address signs nobody out: another page could link to it. */
export function loader() {
  requireAccounts();
  return redirect("/");
}

export async function action({ request, context }: Route.ActionArgs) {
  requireAccounts();
  const session = context.get(organiserSession);
  const { organiser } = session;
  // First here: the cookie goes also if the service can't be reached.
  session.end();
  if (organiser) await endSession(request, organiser.accessToken);
  return redirect("/", 303);
}
