import { useCallback, useState } from "react";

import { fieldId } from "../components/submission-field-ids";
import type { FreeTick } from "../components/submission-form";

/**
 * Whether „Безплатно“ is ticked. It is read from the page and not kept apart
 * from it, because it can be ticked before the scripts run.
 */
export function useFreeTick(): FreeTick {
  const [isTicked, setIsTicked] = useState(false);
  const read = useCallback(() => {
    const box = document.querySelector<HTMLInputElement>(`#${fieldId("free")}`);
    setIsTicked(box?.checked ?? false);
  }, []);
  return { isTicked, read };
}
