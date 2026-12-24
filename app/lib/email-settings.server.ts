import { env } from "cloudflare:workers";

import { type EmailSettings, parseEmailSettings } from "../domain/email-settings";
import { logEntry } from "./log.server";

/** The settings for sending emails, or null on a site that sends none. */
export function emailSettings(): EmailSettings | null {
  return parseEmailSettings(env).settings;
}

/**
 * Logs which settings are missing or wrong, if only some are right. Not for
 * pages: anyone could fill the log by opening them.
 */
export function logWrongEmailSettings() {
  const { wrong } = parseEmailSettings(env);
  if (wrong.length > 0) {
    logEntry({ event: "email_settings_wrong", settings: wrong });
  }
}
