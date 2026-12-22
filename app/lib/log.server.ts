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
  console.error(
    JSON.stringify({
      event,
      // Cloudflare sets cf-ray on every request it passes on.
      requestId: request.headers.get("cf-ray") ?? crypto.randomUUID(),
      code,
      reason,
    }),
  );
}
