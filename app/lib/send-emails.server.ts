import { waitUntil } from "cloudflare:workers";

import type { Email } from "../domain/email";
import type { EmailSettings } from "../domain/email-settings";
import { texts } from "../texts/bg";
import { approvedEmail, refusedEmail, reviewEmail } from "../texts/emails-bg";
import { CONTACT_EMAIL } from "../texts/privacy-bg";
import { type DetailsRow, toDetails } from "./event-details.server";
import { emailSettings, logWrongEmailSettings } from "./email-settings.server";
import { logEntry } from "./log.server";
import { reviewLink } from "./review-link.server";
import { createSupabaseClient, DATABASE_TIMEOUT_MS } from "./supabase.server";

/** How long the email service may take for one email. */
const SERVICE_TIMEOUT_MS = 10_000;

/** What `take_due_emails()` gives; the generated types only say JSON. */
type DueEmail = { id: string; attempt: number; event_id: string } & (
  | { kind: "review"; event: DetailsRow }
  | {
      kind: "approved" | "refused";
      title: string;
      refusal_reason: string | null;
      to: string;
    }
);

type AddressedEmail = Email & { to: string; replyTo?: string };

/** Sends what is due after the current answer, which doesn't wait for it. */
export function sendDueEmailsAfterAnswer() {
  waitUntil(sendDueEmails());
}

/**
 * Sends the emails about sent events that are due, at most 10. One that fails
 * stays in the database, which has already planned its next try, so a run may
 * end at any point. Never throws; what goes wrong is logged without saying whom
 * an email is for.
 */
export async function sendDueEmails(): Promise<void> {
  const settings = emailSettings();
  if (!settings) {
    logWrongEmailSettings();
    return;
  }
  const runId = crypto.randomUUID();

  const { data, problem } = await ask("take_due_emails", {
    site_key: settings.siteKey,
  });
  if (problem || !Array.isArray(data)) {
    logEntry({
      event: "emails_not_taken",
      runId,
      problem: problem ?? "database_failed",
    });
    return;
  }

  for (const due of data as DueEmail[]) {
    const about = { runId, kind: due.kind, attempt: due.attempt };
    const failure = await send(settings, due);
    if (failure) logEntry({ event: "email_failed", ...about, problem: failure });

    const stored = await ask("record_email_result", {
      site_key: settings.siteKey,
      email_id: due.id,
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
    if (failure === "status_429") return;
  }
}

/** Calls a database function. A problem is a short code, never a message. */
async function ask(
  ...[name, input]:
    | ["take_due_emails", { site_key: string }]
    | [
        "record_email_result",
        {
          site_key: string;
          email_id: string;
          was_sent: boolean;
          problem: string;
        },
      ]
): Promise<{ data?: unknown; problem?: string }> {
  try {
    const { data, error } = await createSupabaseClient()
      .rpc(name, input)
      .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
    if (!error) return { data };
    const isCode = /^[0-9A-Z]{5,8}$/.test(error.code ?? "");
    return { problem: `database_${isCode ? error.code : "failed"}` };
  } catch {
    return { problem: "database_failed" };
  }
}

/** Hands one email to the service. Gives a code for what went wrong, or null. */
async function send(
  settings: EmailSettings,
  due: DueEmail,
): Promise<string | null> {
  let email: AddressedEmail;
  try {
    email = await write(settings, due);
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
        "Idempotency-Key": due.id,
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
    return {
      ...reviewEmail(toDetails(due.event), link),
      to: settings.adminEmail,
    };
  }
  const email =
    due.kind === "approved"
      ? approvedEmail(due.title, `${settings.siteUrl}/events/${due.event_id}`)
      : refusedEmail(due.title, due.refusal_reason);
  // Not the admin's address, which strangers shouldn't get.
  return { ...email, to: due.to, replyTo: CONTACT_EMAIL };
}
