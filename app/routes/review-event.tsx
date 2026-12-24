import { createContext, data, replace, useNavigation } from "react-router";

import { EventReviewView } from "../components/event-review";
import { isEventId } from "../domain/event-id";
import {
  parseReason,
  type ReviewAnswer,
  type Verdict,
} from "../domain/review";
import { emailSettings } from "../lib/email-settings.server";
import { readFormFields } from "../lib/form-fields.server";
import { isReviewCode } from "../lib/review-link.server";
import { decide, loadReview } from "../lib/review.server";
import { sendDueEmailsAfterAnswer } from "../lib/send-emails.server";
import { DATABASE_TIMEOUT_MS } from "../lib/supabase.server";
import { useHasAccounts } from "../lib/use-has-accounts";
import { useReviewAnswer } from "../lib/use-review-answer";
import { reviewTexts, texts } from "../texts/bg";
import type { Route } from "./+types/review-event";

export { ErrorPage as ErrorBoundary } from "./error-page";

const NOT_CACHED = { "Cache-Control": "no-store" };

/**
 * Ends the time for the database. Without scripts the page is made again right
 * after a decision, and both together have to be quick enough.
 */
const timeLimit = createContext<AbortSignal | null>(null);

/** For every answer, also the errors: each is about a secret address. */
export function headers() {
  return NOT_CACHED;
}

/**
 * The site's key and the link's code, if the link is complete. Anything else
 * looks like an event that doesn't exist, without asking the database.
 */
async function checkLink(request: Request, eventId: string) {
  const settings = emailSettings();
  const code = new URL(request.url).searchParams.get("code") ?? "";
  if (
    !isEventId(eventId) ||
    !settings ||
    !(await isReviewCode(settings.siteKey, eventId, code))
  ) {
    throw notFound();
  }
  return { siteKey: settings.siteKey, code };
}

function notFound() {
  return data(null, { status: 404, headers: NOT_CACHED });
}

/** Shows the event. Mail programs open links too, so this changes nothing. */
export async function loader({ request, params, context }: Route.LoaderArgs) {
  const { eventId } = params;
  const { siteKey } = await checkLink(request, eventId);

  const afterDecision = context.get(timeLimit);
  const loaded = await loadReview(
    request,
    siteKey,
    eventId,
    afterDecision ?? AbortSignal.timeout(DATABASE_TIMEOUT_MS),
  );
  if (loaded.status === "notFound") throw notFound();
  if (loaded.status === "found") {
    return { asOf: new Date().toISOString(), review: loaded.review };
  }
  if (!afterDecision) throw data(null, { status: 503, headers: NOT_CACHED });
  // An error page would lose the reason that the admin typed.
  return { asOf: new Date().toISOString(), review: null };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const { eventId } = params;
  const { siteKey, code } = await checkLink(request, eventId);
  const fields = await readFormFields(request);
  // Not before: a slow connection takes nothing from the database's time.
  const signal = AbortSignal.timeout(DATABASE_TIMEOUT_MS);
  context.set(timeLimit, signal);

  // Only a reason can make the request so large.
  if (!fields) return answer(422, { mistake: "tooLong" });

  const typed = fields.get("reason") ?? "";
  const verdict = toVerdict(fields.get("intent"));
  if (!verdict) throw data(null, { status: 400, headers: NOT_CACHED });
  // The database takes a reason only for refusing.
  const { reason, mistake } = parseReason(verdict === "refused" ? typed : "");
  if (mistake) return answer(422, { reason: typed, mistake });

  const outcome = await decide(
    request,
    siteKey,
    eventId,
    { verdict, reason },
    signal,
  );
  switch (outcome) {
    case "decided":
      sendDueEmailsAfterAnswer();
      return showDecision(eventId, code);
    case "alreadyDecided":
      return showDecision(eventId, code);
    case "over":
      return answer(409, { reason: typed, notice: "over" });
    case "notFound":
      throw notFound();
    case "failed":
      return answer(503, { reason: typed, notice: "notConfirmed" });
  }
}

/**
 * In the browser, so that a request without an answer doesn't end on the error
 * page: the reason would be lost.
 */
export async function clientAction({
  request,
  serverAction,
}: Route.ClientActionArgs) {
  // Sending uses up the request.
  const sent = request.clone();
  try {
    return await serverAction();
  } catch (error) {
    // What `fetch` throws without an answer. An error of the site is never one
    // online, because React Router hides what it was.
    if (!(error instanceof TypeError)) throw error;
    const fields = new URLSearchParams(await sent.text());
    // The status keeps React Router from loading the event again.
    return answer(503, {
      reason: fields.get("reason") ?? "",
      notice: "noAnswer",
    });
  }
}

function toVerdict(intent: string | null): Verdict | null {
  return intent === "approved" || intent === "refused" ? intent : null;
}

function answer(status: number, changes: Partial<ReviewAnswer>) {
  const complete: ReviewAnswer = {
    reason: "",
    mistake: null,
    notice: null,
    ...changes,
  };
  return data(complete, { status, headers: NOT_CACHED });
}

/** Back to the link, so that reloading sends nothing. */
function showDecision(eventId: string, code: string) {
  return replace(`/review-event/${eventId}?code=${code}`, {
    status: 303,
    headers: NOT_CACHED,
  });
}

/** Never the event's title, which would stay in the browser's history. */
function pageTitle(answer: ReviewAnswer | undefined, isDecided: boolean) {
  const title = `${isDecided ? reviewTexts.decidedTitle : reviewTexts.title} | ${texts.siteName}`;
  if (answer?.mistake) return `${texts.mistakesTitle}: ${title}`;
  // An event that is over can't be published by trying again.
  return answer?.notice && answer.notice !== "over"
    ? `${texts.tryAgain}: ${title}`
    : title;
}

export default function ReviewEvent({
  loaderData: { asOf, review },
  actionData,
}: Route.ComponentProps) {
  const isDecided = review !== null && review.decision !== null;
  const { focusId, isOver } = useReviewAnswer(actionData, review);
  const waiting = useNavigation().state !== "idle";
  const hasAccounts = useHasAccounts();

  return (
    <>
      <title>{pageTitle(actionData, isDecided)}</title>
      <EventReviewView
        asOf={asOf}
        review={review}
        isOver={isOver}
        answer={actionData ?? null}
        focusId={focusId}
        waiting={waiting}
        hasAdminPages={hasAccounts}
      />
    </>
  );
}
