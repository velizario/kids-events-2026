/** This computer, or one at home that is named by its number. */
const LOCAL_HOST = /^(localhost|[\d.]+|\[.*\])$/;

/**
 * Where a request without encryption should go instead, or null if it is fine.
 * An own domain at Cloudflare answers also without encryption, and what a
 * visitor types into a form could then be read on its way.
 */
export function secureAddress(address: string): string | null {
  const url = new URL(address);
  if (url.protocol !== "http:" || LOCAL_HOST.test(url.hostname)) return null;
  url.protocol = "https:";
  return url.href;
}
