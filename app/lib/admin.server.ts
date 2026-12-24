import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createContext,
  data,
  redirect,
  type RouterContextProvider,
} from "react-router";

import type {
  AdminEvent,
  AdminOverview,
  FoundEvent,
  SiteUse,
} from "../domain/admin";
import type { ReportKind } from "../domain/report";
import { requireAccounts } from "./accounts-setting.server";
import type { Database } from "./database.types";
import { emailSettings } from "./email-settings.server";
import { type DetailsRow, toDetails } from "./event-details.server";
import { codeForLog, logFailure } from "./log.server";
import { isSignedOut } from "./organiser-account.server";
import { type Organiser, organiserSession } from "./organiser-session.server";
import { reviewLink } from "./review-link.server";
import { createSupabaseClient, DATABASE_TIMEOUT_MS } from "./supabase.server";

/** What the database says to an organiser who isn't the admin. */
const NOT_ADMIN = "KE003";

/**
 * Ends the time for the database, once a step has asked it. Without scripts the
 * page is made again right after a step, and both together have to be quick.
 */
export const stepLimit = createContext<AbortSignal | null>(null);

/** Asks the database one thing as the admin. Null after a failure. */
type Ask = <T>(
  run: (
    client: SupabaseClient<Database>,
  ) => Question<T>,
) => Promise<{ data: T } | null>;

type Question<T> = {
  setHeader(name: string, value: string): Question<T>;
  abortSignal(signal: AbortSignal): PromiseLike<{
    data: T | null;
    error: { code: string } | null;
  }>;
};

/**
 * For the admin's pages, of which `path` is the one that was asked for. Whoever
 * isn't signed in is led to signing in. The database decides who the admin is,
 * for each question again; for anybody else there is no such page. The cause of
 * a failure is already logged, under the name `event`.
 */
export function askAsAdmin(
  request: Request,
  context: Readonly<RouterContextProvider>,
  path: string,
  event: "admin_page_not_loaded" | "admin_step_failed",
): Ask {
  requireAccounts();
  const session = context.get(organiserSession);
  const signIn = () =>
    redirect(`/sign-in?next=${encodeURIComponent(path)}`, {
      status: request.method === "GET" ? 302 : 303,
    });
  if (session.isUnclear) throw data(null, { status: 503 });
  if (!session.organiser) throw signIn();
  const { accessToken } = session.organiser;
  let signal = context.get(stepLimit);

  return async (run) => {
    // Not before: a slow connection takes nothing from the database's time.
    signal ??= AbortSignal.timeout(DATABASE_TIMEOUT_MS);
    if (event === "admin_step_failed") context.set(stepLimit, signal);
    let code: string | undefined;
    try {
      const { data: answer, error } = await run(createSupabaseClient())
        .setHeader("Authorization", `Bearer ${accessToken}`)
        .abortSignal(signal);
      if (!error) return { data: answer! };
      code = error.code;
    } catch {
      // Not the exception's text: nobody knows what it holds.
    }
    if (code === NOT_ADMIN) throw data(null, { status: 404 });
    if (code !== undefined && isSignedOut(code)) {
      session.end();
      throw signIn();
    }
    logFailure(request, { event, code: codeForLog(code) });
    return null;
  };
}

/** Whether to show the way to the admin's pages. False if nobody knows. */
export async function isAdmin(organiser: Organiser): Promise<boolean> {
  try {
    const { data: answer } = await createSupabaseClient()
      .rpc("is_admin")
      .setHeader("Authorization", `Bearer ${organiser.accessToken}`)
      .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
    return answer === true;
  } catch {
    return false;
  }
}

/** What `admin_overview()` gives; the generated types only say JSON. */
type OverviewRow = {
  waiting: {
    event_id: string;
    title: string;
    starts_at: string | null;
    is_change: boolean;
  }[];
  sources: {
    name: string;
    is_enabled: boolean;
    has_permission: boolean;
    last_success_at: string | null;
  }[];
  blocked: { email: string; blocked_at: string }[];
};

export async function loadOverview(ask: Ask): Promise<AdminOverview | null> {
  const answer = await ask((client) => client.rpc("admin_overview"));
  if (!answer) return null;
  const { waiting, sources, blocked } = answer.data as unknown as OverviewRow;
  const settings = emailSettings();
  return {
    waiting: await Promise.all(
      waiting.map(async ({ event_id, title, starts_at, is_change }) => ({
        eventId: event_id,
        title,
        startsAt: starts_at,
        isChange: is_change,
        reviewLink: settings && (await reviewLink(settings, event_id)),
      })),
    ),
    sources: sources.map((source) => ({
      name: source.name,
      isEnabled: source.is_enabled,
      hasPermission: source.has_permission,
      lastSuccessAt: source.last_success_at,
    })),
    blocked: blocked.map(({ email, blocked_at }) => ({
      email,
      blockedAt: blocked_at,
    })),
  };
}

/** What `admin_site_use()` gives. */
type SiteUseRow = {
  reports: {
    id: string;
    event_id: string;
    title: string;
    kind: ReportKind;
    message: string | null;
    reported_at: string;
  }[];
  counts: SiteUse["counts"];
};

/** What visitors report, and how much the site is used. */
export async function loadSiteUse(ask: Ask): Promise<SiteUse | null> {
  const answer = await ask((client) => client.rpc("admin_site_use"));
  if (!answer) return null;
  const { reports, counts } = answer.data as unknown as SiteUseRow;
  return {
    reports: reports.map(({ event_id, reported_at, ...report }) => ({
      ...report,
      eventId: event_id,
      reportedAt: reported_at,
    })),
    counts,
  };
}

export async function findEvents(
  ask: Ask,
  wanted: string,
): Promise<FoundEvent[] | null> {
  const answer = await ask((client) =>
    client.rpc("admin_find_events", { wanted }),
  );
  return (
    answer &&
    answer.data.map((row) => ({
      eventId: row.event_id,
      title: row.title,
      state: row.state as FoundEvent["state"],
      startsAt: row.starts_at as string | null,
    }))
  );
}

/** What `admin_event()` gives; the generated types only say JSON. */
type AdminEventRow = DetailsRow & {
  state: AdminEvent["state"];
  is_published: boolean;
  can_show: boolean;
  source: string | null;
  contact_email: string | null;
  is_sender_blocked: boolean;
};

export async function loadAdminEvent(
  ask: Ask,
  eventId: string,
): Promise<AdminEvent | "notFound" | null> {
  const answer = await ask((client) =>
    client.rpc("admin_event", { wanted_id: eventId }),
  );
  if (!answer) return null;
  const row = answer.data as unknown as AdminEventRow | null;
  if (!row) return "notFound";
  return {
    event: toDetails(row),
    state: row.state,
    isPublished: row.is_published,
    canShow: row.can_show,
    source: row.source,
    contactEmail: row.contact_email,
    isSenderBlocked: row.is_sender_blocked,
  };
}
