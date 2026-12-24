import { data, redirect, useNavigation } from "react-router";

import { MyEventView } from "../components/my-event";
import { NOTICE_ID } from "../components/notice";
import { isEventId } from "../domain/event-id";
import { type MyEventNotice, toMyEventStep } from "../domain/my-event";
import { requireAccounts } from "../lib/accounts-setting.server";
import { readFormFields } from "../lib/form-fields.server";
import { loadMyEvent, manageMyEvent } from "../lib/organiser-account.server";
import {
  requireOrganiser,
  withOrganiser,
} from "../lib/organiser-session.server";
import { useFocusAfterAnswer, useHeadingFocus } from "../lib/use-focus";
import { texts } from "../texts/bg";
import { myEventTexts } from "../texts/my-event-bg";
import type { Route } from "./+types/my-event";

export { ErrorPage as ErrorBoundary } from "./error-page";

export const middleware: Route.MiddlewareFunction[] = [withOrganiser];

function notFound() {
  return data(null, { status: 404 });
}

export async function loader({ request, params, context }: Route.LoaderArgs) {
  requireAccounts();
  const { organiser, session } = requireOrganiser(context);
  if (!isEventId(params.eventId)) throw notFound();
  const mine = await loadMyEvent(request, organiser, params.eventId);
  if (mine === "signedOut") {
    session.end();
    throw redirect("/sign-in");
  }
  if (mine === "notFound") throw notFound();
  if (mine === "failed") throw data(null, { status: 503 });
  return { asOf: new Date().toISOString(), mine };
}

const DONE = {
  cancel: "cancelled",
  restore: "restored",
  withdraw: "withdrawn",
} as const;

export async function action({ request, params, context }: Route.ActionArgs) {
  requireAccounts();
  const { organiser, session } = requireOrganiser(context);
  const { eventId } = params;
  if (!isEventId(eventId)) throw notFound();
  const step = toMyEventStep((await readFormFields(request))?.get("intent") ?? null);
  // Not something that the page sends.
  if (!step) throw data(null, { status: 400 });

  switch (await manageMyEvent(request, organiser, eventId, step)) {
    case "done":
      if (
        step === "withdraw" &&
        (await loadMyEvent(request, organiser, eventId)) === "notFound"
      ) {
        // It was the event itself, not a change of it.
        return redirect("/my-events", 303);
      }
      return say(DONE[step]);
    case "notPossible":
      return say("notPossible", 409);
    case "notFound":
      // Most likely withdrawn already, and only the answer was lost.
      if (step === "withdraw") return redirect("/my-events", 303);
      throw notFound();
    case "signedOut":
      session.end();
      return redirect("/sign-in", 303);
    case "failed":
      return say("notConfirmed", 503);
  }
}

/** The page has to show what is possible now, also after a refusal. */
export function shouldRevalidate() {
  return true;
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

function say(notice: MyEventNotice, status = 200) {
  return data({ notice }, { status });
}

export default function MyEventPage({
  loaderData: { asOf, mine },
  actionData,
}: Route.ComponentProps) {
  const headingRef = useHeadingFocus();
  const waiting = useNavigation().state !== "idle";
  useFocusAfterAnswer(actionData, NOTICE_ID);

  return (
    <>
      {/* Never the event's title, which would stay in the browser's history. */}
      <title>{`${myEventTexts.title} | ${texts.siteName}`}</title>
      <MyEventView
        mine={mine}
        asOf={asOf}
        notice={actionData?.notice ?? null}
        headingRef={headingRef}
        waiting={waiting}
      />
    </>
  );
}
