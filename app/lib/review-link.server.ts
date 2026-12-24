import type { EmailSettings } from "../domain/email-settings";

/**
 * The address where the admin decides on a sent event. Its code is made from
 * the event's ID and the site's key, so nobody else can make one, and it opens
 * no other event. It belongs only in the email to the admin.
 */
export async function reviewLink(
  { siteKey, siteUrl }: Pick<EmailSettings, "siteKey" | "siteUrl">,
  eventId: string,
): Promise<string> {
  const code = await crypto.subtle.sign(
    "HMAC",
    await importKey(siteKey),
    new TextEncoder().encode(eventId),
  );
  return `${siteUrl}/review-event/${eventId}?code=${toText(new Uint8Array(code))}`;
}

/** Whether a code from an address, which may be anything, is this event's. */
export async function isReviewCode(
  siteKey: string,
  eventId: string,
  code: string,
): Promise<boolean> {
  const bytes = toBytes(code);
  // `verify` takes the same time wherever a wrong code differs.
  return (
    bytes !== null &&
    crypto.subtle.verify(
      "HMAC",
      await importKey(siteKey),
      bytes,
      new TextEncoder().encode(eventId),
    )
  );
}

function importKey(siteKey: string) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(siteKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/** As base64url: safe in an address. */
function toText(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace("=", "");
}

/** The 32 bytes of a code, or null unless `toText` writes them the same way. */
function toBytes(code: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[\w-]{43}$/.test(code)) return null;
  const binary = atob(code.replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = Uint8Array.from(binary, (byte) => byte.charCodeAt(0));
  // The last character has two bits to spare, so four of them mean the same.
  return toText(bytes) === code ? bytes : null;
}
