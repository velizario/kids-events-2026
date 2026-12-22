import type { ShareResult } from "../domain/share";
import { useScriptsRun } from "../lib/use-scripts-run";
import { texts } from "../texts/bg";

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
    <div className="mt-4">
      {/* As high as the button, so nothing moves when it appears. */}
      <div className="min-h-12.5">
        {scriptsRun && (
          <button
            type="button"
            onClick={onShare}
            className="w-full rounded-2xl border border-ink bg-white px-4 py-3 text-center font-bold"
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
