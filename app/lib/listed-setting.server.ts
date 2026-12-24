import { env } from "cloudflare:workers";

/** Whether search engines may list the site: off until the owner launches it. */
export function isListed(): boolean {
  return env.SITE_LISTED === "on";
}

/** For the files for search engines: without listing they don't exist. */
export function requireListed() {
  if (!isListed()) {
    throw new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
