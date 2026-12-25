import type { EventCategory } from "./event-card";
import type { EventDetails } from "./event-details";

/** What became of an event that an organiser sent. */
export type EventState =
  | "waiting"
  | "published"
  /** By the organiser. Its page stays and says so. */
  | "cancelled"
  /** It was published before. */
  | "hidden"
  | "refused"
  | "over";

/** What the organiser has to know about the last change of an event. */
export type LastChange = {
  /** Null without one, and once it was approved or withdrawn. */
  changeState: "waiting" | "refused" | null;
  changeRefusalReason: string | null;
};

/** An event as the organiser who sent it sees it. */
export type MyEvent = {
  eventId: string;
  title: string;
  category: EventCategory;
  state: EventState;
  refusalReason: string | null;
  /** The next date, or the last one if all have passed, as ISO 8601. */
  startsAt: string | null;
} & LastChange;

/** The same with everything that is public about it, for its own page. */
export type MyEventDetails = {
  event: EventDetails;
  state: EventState;
  refusalReason: string | null;
} & LastChange;

/** What an organiser can do at once, without the admin. */
export type MyEventStep = "cancel" | "restore" | "withdraw";

export function toMyEventStep(intent: string | null): MyEventStep | null {
  return intent === "cancel" || intent === "restore" || intent === "withdraw"
    ? intent
    : null;
}

/** Whether another change can be sent now. */
export function canChange({
  state,
  changeState,
}: Pick<MyEventDetails, "state" | "changeState">): boolean {
  return state === "published" && changeState !== "waiting";
}

/** What became of a step. */
export type MyEventNotice =
  | "cancelled"
  | "restored"
  | "withdrawn"
  | "notPossible"
  /** The next two may have happened all the same. */
  | "notConfirmed"
  | "noAnswer";
