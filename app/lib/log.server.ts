type Failure = {
  event: string;
  code: string | undefined;
  /** The status of an answer. */
  status?: number;
  reason?: string;
};

/**
 * Logs one structured entry. Only the ID is taken from the request: its address
 * and headers can hold personal data.
 */
export function logFailure(
  request: Request,
  { event, code, status, reason }: Failure,
) {
  logEntry({
    event,
    // Cloudflare sets cf-ray on every request it passes on.
    requestId: request.headers.get("cf-ray") ?? crypto.randomUUID(),
    code,
    status,
    reason,
  });
}

/**
 * The code of a database error, if it is one. Anything between the site and the
 * database can put other things there, also what was sent.
 */
export function codeForLog(code: unknown): string | undefined {
  return typeof code === "string" && /^[0-9A-Z]{5,8}$/.test(code)
    ? code
    : undefined;
}

/** Logs an entry as it is: whoever calls takes care that it says no secret. */
export function logEntry(entry: { event: string } & Record<string, unknown>) {
  console.error(JSON.stringify(entry));
}
