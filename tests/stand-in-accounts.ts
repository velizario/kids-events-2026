import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";

type Session = { id: string; email: string; accessToken: string };
type Answer = { status: number; body: unknown };

const HOUR = 60 * 60;
const refusal = (status: number, error_code: string): Answer => ({
  status,
  // What the service says can repeat what was sent.
  body: { code: status, error_code, msg: "Refused for someone@example.test" },
});

const encoded = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * The part of the stand-in database that signs organisers in, as Supabase does
 * at `/auth/v1/`. A test reads the code here instead of in an email.
 */
export function standInAccounts() {
  const codes = new Map<string, string>();
  /** By the token that renews each. */
  const sessions = new Map<string, Session>();
  let lifetime = HOUR;
  let refused: Answer | null = null;

  /** `id` stays the same when a session is renewed. */
  function open(email: string, id = randomUUID() as string) {
    const refreshToken = randomUUID();
    const exp = Math.floor(Date.now() / 1000) + lifetime;
    const accessToken = `${encoded({ alg: "none" })}.${encoded({ email, exp, session_id: id, n: randomUUID() })}.sign`;
    sessions.set(refreshToken, { id, email, accessToken });
    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: "bearer",
      expires_in: lifetime,
      user: { email },
    };
  }

  const sessionOf = (request: IncomingMessage) => {
    const token = request.headers.authorization?.replace("Bearer ", "");
    return [...sessions].find(([, { accessToken }]) => accessToken === token);
  };

  const endpoints: Record<
    string,
    (body: Record<string, unknown>, request: IncomingMessage) => Answer
  > = {
    otp: ({ email }) => {
      const digits = Math.floor(Math.random() * 1e8);
      codes.set(String(email), String(digits).padStart(8, "0"));
      return { status: 200, body: {} };
    },
    verify: ({ email, token, type }) => {
      const address = String(email);
      if (type !== "email" || codes.get(address) !== token) {
        return refusal(403, "otp_expired");
      }
      codes.delete(address);
      return { status: 200, body: open(address.toLowerCase()) };
    },
    "token?grant_type=refresh_token": ({ refresh_token }) => {
      const session = sessions.get(String(refresh_token));
      if (!session) return refusal(400, "refresh_token_not_found");
      sessions.delete(String(refresh_token));
      return { status: 200, body: open(session.email, session.id) };
    },
    "logout?scope=local": (_body, request) => {
      const session = sessionOf(request);
      if (!session) return refusal(403, "session_not_found");
      sessions.delete(session[0]);
      return { status: 204, body: null };
    },
  };

  return {
    /** The code that the last email to an address holds, if there is one. */
    codeFor: (email: string) => codes.get(email),
    /** How many sessions there are. */
    count: () => sessions.size,
    /** Ends every session, as when the account is deleted elsewhere. */
    endAll: () => sessions.clear(),
    /** The seconds for which new tokens work. */
    setLifetime(seconds: number) {
      lifetime = seconds;
    },
    /** Answers everything this way until `reset`. */
    refuseWith(status: number, errorCode: string) {
      refused = refusal(status, errorCode);
    },
    reset() {
      codes.clear();
      sessions.clear();
      lifetime = HOUR;
      refused = null;
    },
    /** The address of the organiser who asks, or null. */
    emailOf: (request: IncomingMessage) => sessionOf(request)?.[1].email ?? null,
    answer(path: string, body: Record<string, unknown>, request: IncomingMessage) {
      const run = endpoints[path.replace("/auth/v1/", "")];
      return refused ?? run?.(body, request) ?? refusal(404, "not_found");
    },
  };
}
