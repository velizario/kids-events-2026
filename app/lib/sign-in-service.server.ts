import { env } from "cloudflare:workers";

import { logFailure } from "./log.server";
import { DATABASE_TIMEOUT_MS } from "./supabase.server";

// Supabase's sign-in service, called directly: its client tries again for up to
// 30 seconds, and a visitor would wait all that time.

/** Sending waits for the email service, too. */
const SENDING_TIMEOUT_MS = 10_000;

/** What proves an organiser. Both tokens are secrets. */
export type Tokens = { accessToken: string; refreshToken: string };

type Answer = { status: number; code: string | undefined; body: unknown };

/** Null if there was no answer. */
async function call(
  path: string,
  body: Record<string, unknown>,
  { accessToken = "", timeout = DATABASE_TIMEOUT_MS } = {},
): Promise<Answer | null> {
  try {
    const response = await fetch(`${env.SUPABASE_URL}/auth/v1/${path}`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json",
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
    const text = await response.text();
    const said = text ? JSON.parse(text) : null;
    return {
      status: response.status,
      code: safeCode(said?.error_code),
      body: said,
    };
  } catch {
    // Not the exception's text: nobody knows what it holds.
    return null;
  }
}

/** Only what looks like one of the service's codes: the rest can be personal. */
function safeCode(code: unknown): string | undefined {
  return typeof code === "string" && /^[a-z_]{3,60}$/.test(code)
    ? code
    : undefined;
}

function log(request: Request, event: string, answer: Answer | null) {
  logFailure(request, { event, code: answer?.code, status: answer?.status });
}

/** The tokens in an answer, if it is a complete one. */
function tokensIn(answer: Answer | null): Tokens | null {
  if (answer?.status !== 200) return null;
  const { access_token, refresh_token } = (answer.body ?? {}) as Record<
    string,
    unknown
  >;
  return typeof access_token === "string" && typeof refresh_token === "string"
    ? { accessToken: access_token, refreshToken: refresh_token }
    : null;
}

/**
 * Sends a code to an address, and makes its account if there is none. The answer
 * doesn't tell which. The cause of "failed" is already logged.
 */
export async function sendCode(
  request: Request,
  email: string,
): Promise<"sent" | "tooMany" | "notAccepted" | "failed"> {
  const answer = await call(
    "otp",
    { email, create_user: true },
    { timeout: SENDING_TIMEOUT_MS },
  );
  if (answer?.status === 200) return "sent";
  if (answer?.status === 429) {
    // Logged, because one limit is for the whole site: then nobody can sign in.
    log(request, "code_not_sent", answer);
    return "tooMany";
  }
  if (
    answer?.code === "email_address_invalid" ||
    answer?.code === "validation_failed"
  ) {
    return "notAccepted";
  }
  log(request, "code_not_sent", answer);
  return "failed";
}

/** Trades a code for a session. The cause of "failed" is already logged. */
export async function checkCode(
  request: Request,
  email: string,
  code: string,
): Promise<Tokens | "wrong" | "tooMany" | "failed"> {
  const answer = await call("verify", { type: "email", email, token: code });
  const tokens = tokensIn(answer);
  if (tokens) return tokens;
  if (answer?.status === 429) {
    log(request, "code_not_checked", answer);
    return "tooMany";
  }
  if (answer?.code === "otp_expired") return "wrong";
  log(request, "code_not_checked", answer);
  return "failed";
}

/** New tokens for old ones. "ended" if the session is over for good. */
export async function renew(
  request: Request,
  refreshToken: string,
): Promise<Tokens | "ended" | "failed"> {
  const answer = await call("token?grant_type=refresh_token", {
    refresh_token: refreshToken,
  });
  const tokens = tokensIn(answer);
  if (tokens) return tokens;
  if (answer && [400, 403, 404].includes(answer.status)) return "ended";
  log(request, "session_not_renewed", answer);
  return "failed";
}

/** Ends one session. If that fails, only the log knows. */
export async function endSession(request: Request, accessToken: string) {
  const answer = await call("logout?scope=local", {}, { accessToken });
  // Everything else means that there was no session any more.
  if (!answer || answer.status === 429 || answer.status >= 500) {
    log(request, "sign_out_failed", answer);
  }
}
