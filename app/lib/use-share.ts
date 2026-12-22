import { useState } from "react";

import type { ShareResult } from "../domain/share";

/**
 * Shares the current page through the device's own sharing, or else copies its
 * address. `result` is what there is to tell the parent, and `attempt` counts
 * the times it was set, so that the same result can be told again.
 */
export function useShare(title: string) {
  const [told, setTold] = useState<{
    attempt: number;
    result: ShareResult | null;
  }>({ attempt: 0, result: null });
  const tell = (result: ShareResult | null) =>
    setTold(({ attempt }) => ({ attempt: attempt + 1, result }));

  async function share() {
    // Without the query and hash, which say how this parent got here.
    const url = `${location.origin}${location.pathname}`;
    // Not every browser has it, whatever the types say.
    if ("share" in navigator) {
      try {
        await navigator.share({ title, url });
        tell(null);
        return;
      } catch (error) {
        // The parent closed the device's sharing: nothing went wrong, and an
        // earlier message is no longer true.
        if (error instanceof Error && error.name === "AbortError") {
          tell(null);
          return;
        }
      }
    }
    try {
      // Throws too where there is no clipboard at all, as without HTTPS.
      await navigator.clipboard.writeText(url);
      tell("copied");
    } catch {
      tell("notCopied");
    }
  }

  return { ...told, share };
}
