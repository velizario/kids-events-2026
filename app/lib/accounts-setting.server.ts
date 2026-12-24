import { env } from "cloudflare:workers";
import { data } from "react-router";

/**
 * Whether organisers can sign in. Online the owner first sets up the emails with
 * the codes, so it is off unless the setting says otherwise.
 */
export function hasAccounts(): boolean {
  return env.ORGANISER_ACCOUNTS === "on";
}

/** For the pages about accounts: without accounts they don't exist. */
export function requireAccounts() {
  if (!hasAccounts()) throw data(null, { status: 404 });
}
