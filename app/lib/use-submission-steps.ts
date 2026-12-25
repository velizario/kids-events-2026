import { type MouseEvent, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import { fieldId, FORM_HEADING_ID } from "../components/submission-field-ids";
import type { SubmissionStep } from "../domain/submission-step";

/**
 * Marks the preview's place in the history, right above the form's. It holds
 * nothing typed. The form can be there too, after sending has failed.
 */
const PREVIEW_ENTRY = "submission-preview";

export function moveFocus(id: string) {
  const target = document.getElementById(id);
  // Only the price fields are ever off, while „Безплатно“ is ticked.
  const isOff = target?.matches(":disabled");
  (isOff ? document.getElementById(fieldId("free")) : target)?.focus();
}

/**
 * What the page shows, from the server's last answer. With scripts the preview
 * gets a place of its own in the browser's history, so Back leads to the form.
 * What was typed is remembered only while the page is open.
 */
export function useSubmissionSteps(answer: SubmissionStep | undefined) {
  const navigate = useNavigate();
  const { state: historyState } = useLocation();
  const isPreviewEntry = historyState === PREVIEW_ENTRY;
  const [lastAnswer, setLastAnswer] = useState(answer);
  const [last, setLast] = useState(answer);

  let step = last;
  if (answer && answer !== lastAnswer) {
    setLastAnswer(answer);
    step = answer;
  } else if (!answer && !isPreviewEntry && last?.name === "preview") {
    // Back from the preview. It is forgotten: Forward shows the form too,
    // which may have changed by then.
    step = {
      name: "form",
      form: last.form,
      mistakes: null,
      notice: null,
      focusId: FORM_HEADING_ID,
    };
  }
  if (step !== last) setLast(step);

  // On a page that comes from the server, `autofocus` moves the focus instead.
  const handled = useRef(step);
  const isLeavingPreview = useRef(false);

  useEffect(() => {
    if (!step || step === handled.current) return;
    handled.current = step;
    isLeavingPreview.current = false;
    moveFocus(step.focusId);
    if (step.name === "preview" && !isPreviewEntry) {
      void navigate(".", { state: PREVIEW_ENTRY, preventScrollReset: true });
    }
  }, [step, isPreviewEntry, navigate]);

  /** For the preview's button, which otherwise asks the server for the form. */
  function returnToForm(click: MouseEvent) {
    // A preview that came as a page has no form behind it to go back to.
    if (!isPreviewEntry) return;
    click.preventDefault();
    // A second tap would leave the form as well.
    if (isLeavingPreview.current) return;
    isLeavingPreview.current = true;
    void navigate(-1);
  }

  return {
    step,
    returnToForm,
    /** To be sent along with each step, so that the place keeps its mark. */
    historyState: isPreviewEntry ? PREVIEW_ENTRY : null,
  };
}
