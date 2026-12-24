import { data, useNavigation } from "react-router";

import { AdminView } from "../components/admin";
import { NOTICE_ID } from "../components/notice";
import { type AdminNotice, isUnclear, parseSearch } from "../domain/admin";
import { isEventId } from "../domain/event-id";
import {
  askAsAdmin,
  findEvents,
  loadOverview,
  loadSiteUse,
  stepLimit,
} from "../lib/admin.server";
import { readFormFields } from "../lib/form-fields.server";
import { withOrganiser } from "../lib/organiser-session.server";
import { useFocusAfterAnswer, useHeadingFocus } from "../lib/use-focus";
import { adminTexts } from "../texts/admin-bg";
import { texts } from "../texts/bg";
import type { Route } from "./+types/admin";

export { ErrorPage as ErrorBoundary } from "./error-page";

export const middleware: Route.MiddlewareFunction[] = [withOrganiser];

export async function loader({ request, context }: Route.LoaderArgs) {
  const ask = askAsAdmin(request, context, "/admin", "admin_page_not_loaded");
  const wanted = parseSearch(new URL(request.url).searchParams.get("q"));
  const [overview, siteUse, found] = await Promise.all([
    loadOverview(ask),
    loadSiteUse(ask),
    wanted === "" ? null : findEvents(ask, wanted),
  ]);
  const complete =
    overview !== null &&
    siteUse !== null &&
    (wanted === "" || found !== null);
  // An error page wouldn't say what became of the step.
  if (!complete && !context.get(stepLimit)) throw data(null, { status: 503 });
  return {
    asOf: new Date().toISOString(),
    overview: complete ? overview : null,
    siteUse,
    wanted,
    found,
  };
}

export async function action({ request, context }: Route.ActionArgs) {
  const ask = askAsAdmin(request, context, "/admin", "admin_step_failed");
  const fields = await readFormFields(request);

  switch (fields?.get("intent")) {
    case "switch-source": {
      const source = fields.get("source") ?? "";
      const to = fields.get("to");
      if (to !== "on" && to !== "off") break;
      const answer = await ask((client) =>
        client.rpc("admin_switch_source", { source, is_on: to === "on" }),
      );
      if (!answer) return say("notConfirmed", 503);
      if (answer.data === "no_permission") return say("noPermission", 422);
      if (answer.data !== "done") break;
      return say(to === "on" ? "sourceOn" : "sourceOff");
    }
    case "unblock": {
      const email = fields.get("email") ?? "";
      const answer = await ask((client) =>
        client.rpc("admin_unblock_sender", { blocked_email: email }),
      );
      return answer ? say("unblocked") : say("notConfirmed", 503);
    }
    case "close-report": {
      const report_id = fields.get("report") ?? "";
      if (!isEventId(report_id)) break;
      const answer = await ask((client) =>
        client.rpc("admin_close_report", { report_id }),
      );
      return answer ? say("reportClosed") : say("notConfirmed", 503);
    }
  }
  // Not something that the page sends.
  throw data(null, { status: 400 });
}

/** In the browser, so that a lost connection doesn't end on the error page. */
export async function clientAction({ serverAction }: Route.ClientActionArgs) {
  try {
    return await serverAction();
  } catch (error) {
    // What `fetch` throws without an answer.
    if (!(error instanceof TypeError)) throw error;
    return say("noAnswer", 503);
  }
}

function say(notice: AdminNotice, status = 200) {
  return data({ notice }, { status });
}

export default function Admin({
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const notice = actionData?.notice ?? null;
  const headingRef = useHeadingFocus();
  const waiting = useNavigation().state !== "idle";
  useFocusAfterAnswer(actionData, NOTICE_ID);
  const title = `${adminTexts.title} | ${texts.siteName}`;

  return (
    <>
      <title>
        {notice && isUnclear(notice) ? `${texts.tryAgain}: ${title}` : title}
      </title>
      <AdminView
        {...loaderData}
        notice={notice}
        headingRef={headingRef}
        waiting={waiting}
      />
    </>
  );
}
