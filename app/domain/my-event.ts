/** What became of an event that an organiser sent. */
export type EventState =
  | "waiting"
  | "published"
  /** It was published before. */
  | "hidden"
  | "refused"
  | "over";

/** An event as the organiser who sent it sees it. */
export type MyEvent = {
  eventId: string;
  title: string;
  state: EventState;
  refusalReason: string | null;
  /** The next date, or the last one if all have passed, as ISO 8601. */
  startsAt: string | null;
};
