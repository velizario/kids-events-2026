import { data, useNavigation } from "react-router";

import { AdminEventView } from "../components/admin-event";
import { NOTICE_ID } from "../components/notice";
import { type AdminNotice, isUnclear } from "../domain/admin";
import { isEventId } from "../domain/event-id";
import { askAsAdmin, loadAdminEvent, stepLimit } from "../lib/admin.server";
import { readFormFields } from "../lib/form-fields.server";
import { withOrganiser } from "../lib/organiser-session.server";
import { useFocusAfterAnswer } from "../lib/use-focus";
import { adminTexts, BLOCK_REASON } from "../texts/admin-bg";
import { texts } from "../texts/bg";
import type { Route } from "./+types/admin-event";

export { ErrorPage as ErrorBoundary } from "./error-page";

export const middleware: Route.MiddlewareFunction[] = [withOrganiser];

function notFound() {
  return data(null, { status: 404 });
}

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const { eventId } = params;
  if (!isEventId(eventId)) throw notFound();
  const path = `/admin/events/${eventId}`;
  const found = await loadAdminEvent(
    askAsAdmin(request, context, path, "admin_page_not_loaded"),
    eventId,
  );
  if (found === "notFound") throw notFound();
  // An error page wouldn't say what became of the step.
  if (!found && !context.get(stepLimit)) throw data(null, { status: 503 });
  return { asOf: new Date().toISOString(), path, found };
}

/** What the page says to each answer of the database. */
const SHOW_NOTICES = new Map<unknown, AdminNotice>([
  ["waiting", "stillWaiting"],
  ["refused", "stillRefused"],
]);
const BLOCK_NOTICES = new Map<unknown, AdminNotice>([
  ["no_sender", "noSender"],
  ["own_address", "ownAddress"],
]);

export async function action({ request, params, context }: Route.ActionArgs) {
  const { eventId } = params;
  if (!isEventId(eventId)) throw notFound();
  const ask = askAsAdmin(
    request,
    context,
    `/admin/events/${eventId}`,
    "admin_step_failed",
  );
  const fields = await readFormFields(request);
  const intent = fields?.get("intent");

  if (intent === "hide" || intent === "show") {
    const isShown = intent === "show";
    const answer = await ask((client) =>
      client.rpc("admin_show_event", { wanted_id: eventId, is_shown: isShown }),
    );
    if (!answer) return say("notConfirmed", 503);
    if (answer.data === "not_found") throw notFound();
    const refusal = SHOW_NOTICES.get(answer.data);
    if (refusal) return say(refusal, 422);
    if (!isShown) return say("hidden");
    return say(answer.data === "source_off" ? "shownSourceOff" : "shown");
  }
  if (intent === "block") {
    const hideEvents = fields?.get("hide-events") === "yes";
    const answer = await ask((client) =>
      client.rpc("admin_block_sender", {
        wanted_id: eventId,
        hide_events: hideEvents,
        reason: BLOCK_REASON,
      }),
    );
    if (!answer) return say("notConfirmed", 503);
    const refusal = BLOCK_NOTICES.get(answer.data);
    if (refusal) return say(refusal, 422);
    return say(hideEvents ? "blockedAndHidden" : "blocked");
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

export default function AdminEvent({
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const notice = actionData?.notice ?? null;
  const waiting = useNavigation().state !== "idle";
  useFocusAfterAnswer(actionData, NOTICE_ID);
  // Never the event's title, which would stay in the browser's history.
  const title = `${adminTexts.eventTitle} | ${texts.siteName}`;

  return (
    <>
      <title>
        {notice && isUnclear(notice) ? `${texts.tryAgain}: ${title}` : title}
      </title>
      <AdminEventView {...loaderData} notice={notice} waiting={waiting} />
    </>
  );
}
