// The settings for emails about sent events. No key is in this file.
// Named with its ending: Node.js runs this file without a build when deploying.
import { isEmailAddress } from "./email-address.ts";

export type EmailSettings = {
  /** The secret with which the site proves itself to the database. */
  siteKey: string;
  /** Where the links in emails lead, without a slash at the end. */
  siteUrl: string;
  apiKey: string;
  /** Only the address; the emails add the site's name. */
  from: string;
  adminEmail: string;
  /** Where the email service takes an email. */
  apiUrl: string;
};

const RESEND = "https://api.resend.com/emails";

/** Which values each setting accepts. Only the last one may be missing. */
const CHECKS = {
  SITE_KEY: (value) => /^\S{32,}$/.test(value),
  SITE_URL: (value) => {
    const url = safeUrl(value);
    return url !== null && url.href === `${url.origin}/`;
  },
  // It goes into a header.
  RESEND_API_KEY: (value) => /^[\x21-\x7e]+$/.test(value),
  EMAIL_FROM: isEmailAddress,
  ADMIN_EMAIL: isEmailAddress,
  EMAIL_API_URL: (value) => value === "" || safeUrl(value) !== null,
} satisfies Record<string, (value: string) => boolean>;

export type EmailSettingName = keyof typeof CHECKS;

export const EMAIL_SETTING_NAMES = Object.keys(CHECKS) as EmailSettingName[];

/**
 * The value, or an empty one if it isn't set. The deployment publishes `off` to
 * switch a setting off, because it can't remove one from the site.
 */
export function emailSettingValue(given: string | undefined): string {
  return given?.trim() && given !== "off" ? given : "";
}

/**
 * All settings, or null together with the names of those that are missing or
 * wrong. A site where none is set has nothing wrong.
 */
export function parseEmailSettings(
  given: Partial<Record<EmailSettingName, string>>,
): { settings: EmailSettings | null; wrong: EmailSettingName[] } {
  const values = Object.fromEntries(
    EMAIL_SETTING_NAMES.map((name) => [name, emailSettingValue(given[name])]),
  ) as Record<EmailSettingName, string>;
  if (EMAIL_SETTING_NAMES.every((name) => values[name] === "")) {
    return { settings: null, wrong: [] };
  }

  const wrong = EMAIL_SETTING_NAMES.filter((name) => !CHECKS[name](values[name]));
  if (wrong.length > 0) return { settings: null, wrong };
  return {
    settings: {
      siteKey: values.SITE_KEY,
      siteUrl: new URL(values.SITE_URL).origin,
      apiKey: values.RESEND_API_KEY,
      from: values.EMAIL_FROM,
      adminEmail: values.ADMIN_EMAIL,
      apiUrl: values.EMAIL_API_URL || RESEND,
    },
    wrong,
  };
}

/** An address that is encrypted, unless it is on this machine. */
function safeUrl(value: string): URL | null {
  const url = URL.canParse(value) ? new URL(value) : null;
  if (url?.protocol === "https:") return url;
  const isLocal = url?.hostname === "localhost" || url?.hostname === "127.0.0.1";
  return url?.protocol === "http:" && isLocal ? url : null;
}
