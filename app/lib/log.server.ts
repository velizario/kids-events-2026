type Failure = {
  event: string;
  code: string | undefined;
  reason: string;
};

/**
 * Logs one structured entry. Only the ID is taken from the request: its address
 * and headers can hold personal data.
 */
export function logFailure(request: Request, { event, code, reason }: Failure) {
  logEntry({
    event,
    // Cloudflare sets cf-ray on every request it passes on.
    requestId: request.headers.get("cf-ray") ?? crypto.randomUUID(),
    code,
    reason,
  });
}

/** Logs an entry as it is: whoever calls takes care that it says no secret. */
export function logEntry(entry: { event: string } & Record<string, unknown>) {
  console.error(JSON.stringify(entry));
}
