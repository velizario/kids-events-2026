import { env } from "cloudflare:workers";

/** Whether search engines may list the site: off until the owner launches it. */
export function isListed(): boolean {
  return env.SITE_LISTED === "on";
}
