import { env } from "cloudflare:workers";

import { type EmailSettings, parseEmailSettings } from "../domain/email-settings";
import { logEntry } from "./log.server";

/**
 * The settings for sending emails, or null on a site that sends none. If only
 * some are set, or one is wrong, the log names them.
 */
export function emailSettings(): EmailSettings | null {
  const { settings, wrong } = parseEmailSettings(env);
  if (wrong.length > 0) {
    logEntry({ event: "email_settings_wrong", settings: wrong });
  }
  return settings;
}
