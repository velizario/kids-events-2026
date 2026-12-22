import { useSyncExternalStore } from "react";

const neverChanges = () => () => {};

/** False on the server and while React takes over its page, then true. */
export function useScriptsRun(): boolean {
  return useSyncExternalStore(
    neverChanges,
    () => true,
    () => false,
  );
}
