import type { EventDetails } from "./event-details";
import type { EventState } from "./my-event";
import type { ReportKind } from "./report";

/** `sourceOff` is a published event whose source is switched off. */
export type AdminEventState = EventState | "sourceOff";

/** An event in a list for the admin. */
export type FoundEvent = {
  eventId: string;
  title: string;
  state: AdminEventState;
  /** The next date, or the last one if all have passed, as ISO 8601. */
  startsAt: string | null;
};

export type WaitingEvent = Omit<FoundEvent, "state"> & {
  /** Where the admin decides. Null on a site without email settings. */
  reviewLink: string | null;
  /** A change of an event that is public already. */
  isChange: boolean;
};

export type SourceSwitch = {
  /** As the database knows it. */
  name: string;
  isEnabled: boolean;
  hasPermission: boolean;
  /** As ISO 8601. Null if it was never collected. */
  lastSuccessAt: string | null;
};

export type AdminOverview = {
  waiting: WaitingEvent[];
  sources: SourceSwitch[];
  blocked: { email: string; blockedAt: string }[];
};

export type OpenReport = {
  id: string;
  eventId: string;
  title: string;
  kind: ReportKind;
  message: string | null;
  /** As ISO 8601. */
  reportedAt: string;
};

/** How often something happened in one period. */
export type Totals = Record<"visit" | "view" | "click", number>;

export type SiteUse = {
  reports: OpenReport[];
  /** The last 7 and the last 30 days, today included. */
  counts: { week: Totals; month: Totals };
};

/** The brief measures the site by it. Null without a visit. */
export function clicksPer100Visits({ visit, click }: Totals): number | null {
  return visit === 0 ? null : (click / visit) * 100;
}

/** Any event as the admin sees it, with all its dates. */
export type AdminEvent = {
  event: EventDetails;
  state: AdminEventState;
  isPublished: boolean;
  /** Hidden, also if it is over. */
  canShow: boolean;
  /** Null for a sent event. */
  source: string | null;
  /** Null for a collected event, and once the address was deleted. */
  contactEmail: string | null;
  isSenderBlocked: boolean;
};

/** What became of a step. */
export type AdminNotice =
  | "sourceOn"
  | "sourceOff"
  | "noPermission"
  | "unblocked"
  | "reportClosed"
  | "hidden"
  | "shown"
  | "shownSourceOff"
  | "stillWaiting"
  | "stillRefused"
  | "blocked"
  | "blockedAndHidden"
  | "noSender"
  | "ownAddress"
  /** The next two may have happened all the same. */
  | "notConfirmed"
  | "noAnswer";

/** The notices after which it helps to try again. */
export const isUnclear = (notice: AdminNotice) =>
  notice === "notConfirmed" || notice === "noAnswer";

/** The most events that a search shows. */
export const FOUND_LIMIT = 20;

/** What was typed for a search, as the database can take it. "" is nothing. */
export function parseSearch(typed: string | null): string {
  return (typed ?? "").replace(/\p{Cc}+/gu, " ").trim().slice(0, 200);
}

/**
 * The page of the admin that signing in should lead back to, or null for any
 * other text, so that no link leads to a foreign site.
 */
export function parseAdminPath(next: string | null): string | null {
  return next !== null &&
    /^\/admin(\/events\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})?$/.test(next)
    ? next
    : null;
}
