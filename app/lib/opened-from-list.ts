/** The state of a link in the list, by which an event's page knows it. */
export const FROM_LIST = { fromList: true };

/** `state` is what the browser kept for an address, so it can be anything. */
export function isFromList(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    "fromList" in state &&
    state.fromList === true
  );
}
