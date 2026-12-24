import { useEffect, useRef, useState } from "react";

import { NOTICE_ID } from "../components/notice";
import { DECISION_ID, REASON_ID } from "../components/review-field-ids";
import type { EventReview, ReviewAnswer } from "../domain/review";

/**
 * What changes on the page for deciding after the server's last answer: what
 * gets the focus, and whether the event can still be published.
 */
export function useReviewAnswer(
  answer: ReviewAnswer | undefined,
  review: EventReview | null,
) {
  const decision = review?.decision ?? null;
  const focusId = decision
    ? DECISION_ID
    : answer?.mistake
      ? REASON_ID
      : answer?.notice
        ? NOTICE_ID
        : null;

  // The event isn't loaded again after "over", nor after the answers that
  // follow, so this is remembered.
  const [hasEnded, setHasEnded] = useState(answer?.notice === "over");
  if (answer?.notice === "over" && !hasEnded) setHasEnded(true);

  // On a page that comes from the server, `autofocus` moves the focus instead.
  const handled = useRef({ answer, decision });
  useEffect(() => {
    const last = handled.current;
    if (answer === last.answer && decision === last.decision) return;
    handled.current = { answer, decision };
    if (focusId) document.getElementById(focusId)?.focus();
  }, [answer, decision, focusId]);

  return { focusId, isOver: hasEnded || (review?.isOver ?? false) };
}
