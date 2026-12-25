import type { ShareResult } from "../domain/share";
import { useScriptsRun } from "../lib/use-scripts-run";
import { texts } from "../texts/bg";
import { OTHER_BUTTON } from "./buttons";

const messages: Record<ShareResult, string> = {
  copied: texts.linkCopied,
  notCopied: texts.linkNotCopied,
};

/** The share button, and what there is to say after it was tapped. */
export function ShareEvent({
  result,
  attempt,
  onShare,
}: {
  result: ShareResult | null;
  attempt: number;
  onShare: () => void;
}) {
  const scriptsRun = useScriptsRun();

  return (
    <div>
      {/* As high as the button, so nothing moves when it appears. */}
      <div className="min-h-12.5">
        {scriptsRun && (
          <button
            type="button"
            onClick={onShare}
            className={`w-full ${OTHER_BUTTON}`}
          >
            {texts.share}
          </button>
        )}
      </div>
      <p role="status" className="mt-2 text-center">
        {/* A new element each time: screen readers speak what is added. */}
        {result && <span key={attempt}>{messages[result]}</span>}
      </p>
    </div>
  );
}
