import { waitUntil } from "cloudflare:workers";

import type { Email } from "../domain/email";
import type { EmailSettings } from "../domain/email-settings";
import type { ReportKind } from "../domain/report";
import { texts } from "../texts/bg";
import {
  aboutSource,
  approvedEmail,
  refusedEmail,
  reportEmail,
  reviewEmail,
  type SourceAlertKind,
} from "../texts/emails-bg";
import { CONTACT_EMAIL } from "../texts/privacy-bg";
import { hasAccounts } from "./accounts-setting.server";
import type { Database } from "./database.types";
import { type DetailsRow, toDetails } from "./event-details.server";
import { emailSettings, logWrongEmailSettings } from "./email-settings.server";
import { codeForLog, logEntry } from "./log.server";
import { reviewLink } from "./review-link.server";
import { createSupabaseClient, DATABASE_TIMEOUT_MS } from "./supabase.server";

/** How long the email service may take for one email. */
const SERVICE_TIMEOUT_MS = 10_000;

/** What `take_due_emails()` gives; the generated types only say JSON. */
type DueEmail = {
  id: string;
  attempt: number;
  /** The public event if a change was decided. */
  event_id: string;
  is_change: boolean;
} & (
  | {
      kind: "review";
      /** `changes` is the public version, if this is a change. */
      event: DetailsRow & { changes: DetailsRow | null };
    }
  | {
      kind: "approved" | "refused";
      title: string;
      refusal_reason: string | null;
      to: string;
    }
);

/** What `take_due_alerts()` gives. */
type DueAlert = {
  id: string;
  attempt: number;
  kind: SourceAlertKind;
  source: string;
  /** Null if the source was never collected. */
  last_success_at: string | null;
};

/** What `take_due_reports()` gives. */
type DueReport = {
  id: string;
  attempt: number;
  kind: "report";
  problem: ReportKind;
  message: string | null;
  event_id: string;
  title: string;
  organiser_url: string | null;
};

type AddressedEmail = Email & { to: string; replyTo?: string };

/** Sends what is due after the current answer, which doesn't wait for it. */
export function sendDueEmailsAfterAnswer() {
  waitUntil(
    withSettings(async (run) => {
      await sendAboutEvents(run);
    }),
  );
}

/** The same for what visitors report. */
export function sendDueReportsAfterAnswer() {
  waitUntil(
    withSettings(async (run) => {
      await sendAboutReports(run);
    }),
  );
}

/**
 * Sends everything that is due: the emails about sent events, and those to the
 * admin about reports and about sources that weren't collected for long.
 * Problems with one kind don't stop the others, unless the service takes no more.
 */
export async function sendAllDueEmails(): Promise<void> {
  await withSettings(async (run) => {
    for (const send of [sendAboutEvents, sendAboutReports, sendAboutSources]) {
      if (!(await send(run))) break;
    }
  });
}

type Run = { id: string; settings: EmailSettings };

async function withSettings(send: (run: Run) => Promise<void>) {
  const settings = emailSettings();
  if (settings) await send({ id: crypto.randomUUID(), settings });
  else logWrongEmailSettings();
}

function sendAboutEvents(run: Run): Promise<boolean> {
  const site_key = run.settings.siteKey;
  return sendDue<DueEmail>(run, {
    notTaken: "emails_not_taken",
    take: () => ask("take_due_emails", { site_key }),
    write: (due) => write(run.settings, due),
    record: (email_id, result) =>
      ask("record_email_result", { site_key, email_id, ...result }),
  });
}

function sendAboutReports(run: Run): Promise<boolean> {
  const { siteKey: site_key, siteUrl, adminEmail } = run.settings;
  return sendDue<DueReport>(run, {
    notTaken: "reports_not_taken",
    take: () => ask("take_due_reports", { site_key }),
    write: ({ title, problem, message, organiser_url, event_id }) => ({
      ...reportEmail(
        { title, problem, message, organiserUrl: organiser_url },
        {
          eventUrl: `${siteUrl}/events/${event_id}`,
          adminUrl: hasAccounts()
            ? `${siteUrl}/admin/events/${event_id}`
            : null,
        },
      ),
      to: adminEmail,
    }),
    record: (report_id, result) =>
      ask("record_report_result", { site_key, report_id, ...result }),
  });
}

function sendAboutSources(run: Run): Promise<boolean> {
  const site_key = run.settings.siteKey;
  return sendDue<DueAlert>(run, {
    notTaken: "alerts_not_taken",
    take: () => ask("take_due_alerts", { site_key }),
    write: (due) => ({
      ...aboutSource(due.kind, due.source, due.last_success_at),
      to: run.settings.adminEmail,
    }),
    record: (alert_id, result) =>
      ask("record_alert_result", { site_key, alert_id, ...result }),
  });
}

/**
 * Sends the emails of one kind that are due, at most 10. One that fails stays in
 * the database, which has already planned its next try, so a run may end at any
 * point. Never throws; what goes wrong is logged without saying whom an email is
 * for. Returns whether the service still takes emails.
 */
async function sendDue<Due extends { id: string; kind: string; attempt: number }>(
  { id: runId, settings }: Run,
  {
    notTaken,
    take,
    write,
    record,
  }: {
    /** The log's name for a database that doesn't give what is due. */
    notTaken: string;
    take: () => Promise<Answer>;
    write: (due: Due) => AddressedEmail | Promise<AddressedEmail>;
    record: (
      id: string,
      result: { was_sent: boolean; problem: string },
    ) => Promise<Answer>;
  },
): Promise<boolean> {
  const { data, problem } = await take();
  if (problem || !Array.isArray(data)) {
    logEntry({
      event: notTaken,
      runId,
      problem: problem ?? "database_failed",
    });
    return true;
  }

  for (const due of data as Due[]) {
    const about = { runId, kind: due.kind, attempt: due.attempt };
    const failure = await send(settings, due.id, () => write(due));
    if (failure) logEntry({ event: "email_failed", ...about, problem: failure });

    const stored = await record(due.id, {
      was_sent: failure === null,
      problem: failure ?? "",
    });
    if (stored.problem) {
      // A sent email then goes out again, and the service drops the repeat.
      logEntry({
        event: "email_result_not_stored",
        ...about,
        problem: stored.problem,
      });
    }
    // The service takes no more for now.
    if (failure === "status_429") return false;
  }
  return true;
}

type Answer = { data?: unknown; problem?: string };
type FunctionName =
  | "take_due_emails"
  | "record_email_result"
  | "take_due_reports"
  | "record_report_result"
  | "take_due_alerts"
  | "record_alert_result";

/** Calls a database function. A problem is a short code, never a message. */
async function ask<Name extends FunctionName>(
  name: Name,
  input: Database["public"]["Functions"][Name]["Args"],
): Promise<Answer> {
  try {
    const { data, error } = await createSupabaseClient()
      .rpc(name, input)
      .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
    if (!error) return { data };
    return { problem: `database_${codeForLog(error.code) ?? "failed"}` };
  } catch {
    return { problem: "database_failed" };
  }
}

/** Hands one email to the service. Gives a code for what went wrong, or null. */
async function send(
  settings: EmailSettings,
  id: string,
  write: () => AddressedEmail | Promise<AddressedEmail>,
): Promise<string | null> {
  let email: AddressedEmail;
  try {
    email = await write();
  } catch {
    return "not_written";
  }

  let answer: string;
  try {
    // The time limit also covers reading the answer.
    const response = await fetch(settings.apiUrl, {
      method: "POST",
      // The key goes to no other address.
      redirect: "manual",
      headers: {
        Authorization: `Bearer ${settings.apiKey}`,
        "Content-Type": "application/json",
        // Tells the service when a try repeats an earlier one.
        "Idempotency-Key": id,
        // Resend refuses a request without it.
        "User-Agent": "kids-events",
      },
      body: JSON.stringify({
        from: `${texts.siteName} <${settings.from}>`,
        to: [email.to],
        reply_to: email.replyTo,
        subject: email.subject,
        text: email.text,
        html: email.html,
      }),
      signal: AbortSignal.timeout(SERVICE_TIMEOUT_MS),
    });
    answer = await response.text();
    if (!response.ok) return `status_${response.status}`;
  } catch {
    return "no_answer";
  }
  return isAccepted(answer) ? null : "broken_answer";
}

/** An accepted email gets an ID from the service. */
function isAccepted(answer: string): boolean {
  try {
    return typeof JSON.parse(answer).id === "string";
  } catch {
    return false;
  }
}

async function write(
  settings: EmailSettings,
  due: DueEmail,
): Promise<AddressedEmail> {
  if (due.kind === "review") {
    const link = await reviewLink(settings, due.event_id);
    const { changes } = due.event;
    const changed = changes && {
      event: toDetails(changes),
      url: `${settings.siteUrl}/events/${changes.event_id}`,
    };
    return {
      ...reviewEmail(toDetails(due.event), link, changed),
      to: settings.adminEmail,
    };
  }
  const email =
    due.kind === "approved"
      ? approvedEmail(
          due.title,
          `${settings.siteUrl}/${due.is_change ? "my-events" : "events"}/${due.event_id}`,
          due.is_change,
        )
      : refusedEmail(due.title, due.refusal_reason, due.is_change);
  // Not the admin's address, which strangers shouldn't get.
  return { ...email, to: due.to, replyTo: CONTACT_EMAIL };
}
