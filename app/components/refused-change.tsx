import type { LastChange } from "../domain/my-event";
import { formatRefusalReason } from "../texts/bg";
import { myEventTexts } from "../texts/my-event-bg";

/** What the organiser has to know after a refused change. */
export function RefusedChange({
  changeState,
  changeRefusalReason,
}: LastChange) {
  if (changeState !== "refused") return null;
  return (
    <p className="mt-2 whitespace-pre-line">
      {myEventTexts.changeRefused} {formatRefusalReason(changeRefusalReason)}
    </p>
  );
}
