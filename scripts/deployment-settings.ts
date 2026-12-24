// The settings of a deployment. They are secrets, the address too, so no
// message repeats a value.
import {
  emailSettingValue,
  parseEmailSettings,
} from "../app/domain/email-settings.ts";

const NAMES = [
  "PREVIEW_URL",
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_API_TOKEN",
  "SUPABASE_PROJECT_REF",
  "SUPABASE_ACCESS_TOKEN",
  "SUPABASE_PUBLISHABLE_KEY",
] as const;

/** Set all of them or none. */
const EMAIL_NAMES = [
  "SITE_KEY",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "ADMIN_EMAIL",
] as const;
type EmailName = (typeof EMAIL_NAMES)[number];

/** What the site needs for emails. Its own address is the one it's put at. */
export type EmailSecrets = Record<EmailName | "SITE_URL", string>;

/** The site takes each of these as not set. */
export const NO_EMAIL_SECRETS: EmailSecrets = {
  SITE_KEY: "off",
  RESEND_API_KEY: "off",
  EMAIL_FROM: "off",
  ADMIN_EMAIL: "off",
  SITE_URL: "off",
};

export type Environment = Record<string, string | undefined>;

export type Settings = Record<(typeof NAMES)[number], string> & {
  /** `<name>.<account>.workers.dev`, or a domain of our own. */
  host: string;
  /** The Worker's name. */
  name: string;
  /** Organisers can sign in. */
  hasAccounts: boolean;
  /** Search engines may list the site. */
  isListed: boolean;
  /** Not there for a site without emails. */
  email?: EmailSecrets;
};

// Compared as written, not as a parsed URL: that would silently drop a line
// break or the usual port.
const ADDRESS =
  /^https:\/\/((?=[a-z0-9-]{16,63}\.)[a-z0-9][a-z0-9-]*\.[a-z0-9-]+\.workers\.dev)\/?$/;

// What a listed site may use too. Its address needs no random part.
const SIMPLE_ADDRESS =
  /^https:\/\/([a-z0-9][a-z0-9-]{0,62}\.[a-z0-9-]+\.workers\.dev)\/?$/;
// Not one that ends like Cloudflare's: above is what those look like.
const OWN_DOMAIN =
  /^https:\/\/((?=[a-z0-9.-]{4,63}\/?$)(?!.*\.workers\.dev\/?$)(?:[a-z0-9][a-z0-9-]*\.)+[a-z][a-z0-9-]+)\/?$/;
const isOwnDomain = (host: string) => !host.endsWith(".workers.dev");

/** A setting that is `on` or `off`, which it also is if it isn't set. */
function readSwitch(env: Environment, name: string) {
  const value = env[name]?.trim() ? env[name] : "off";
  return {
    isOn: value === "on",
    problems:
      value === "on" || value === "off"
        ? []
        : [
            `${name} must be on or off, in small letters and without spaces or line breaks`,
          ],
  };
}

/** What is wrong with a project's reference, or null. */
export function problemWithProjectRef(value: string): string | null {
  return /^[a-z0-9]{20}$/.test(value)
    ? null
    : "SUPABASE_PROJECT_REF must be 20 small letters or digits, not an address";
}

/** Chance gives fewer than 6 different ones about 4 times in 100,000. */
function endsRandomly(name: string): boolean {
  const end = /[0-9a-f]{16}$/.exec(name)?.[0] ?? "";
  return new Set(end).size >= 6;
}

const EMAIL_RULES: Record<EmailName, string> = {
  SITE_KEY:
    "at least 32 random characters without spaces or line breaks, and not the key for local development, which is public",
  RESEND_API_KEY:
    "a key that starts with re_, without spaces or line breaks",
  EMAIL_FROM: "one email address and nothing more",
  ADMIN_EMAIL: "one email address and nothing more",
};

/** The settings for emails, if there are any, and what is wrong with them. */
function readEmailSettings(
  env: Environment,
  host: string,
): { email?: EmailSecrets; problems: string[] } {
  const valueOf = (name: EmailName) => emailSettingValue(env[name]);
  if (EMAIL_NAMES.every((name) => valueOf(name) === "")) {
    return { problems: [] };
  }

  const email: EmailSecrets = {
    SITE_KEY: valueOf("SITE_KEY"),
    RESEND_API_KEY: valueOf("RESEND_API_KEY"),
    EMAIL_FROM: valueOf("EMAIL_FROM"),
    ADMIN_EMAIL: valueOf("ADMIN_EMAIL"),
    SITE_URL: `https://${host}`,
  };
  const { wrong } = parseEmailSettings(email);
  const isWrong = (name: EmailName) =>
    wrong.includes(name) ||
    (name === "SITE_KEY" && /local-only/i.test(email[name])) ||
    (name === "RESEND_API_KEY" && !/^re_./.test(email[name]));
  const problems = EMAIL_NAMES.filter(isWrong).map((name) =>
    email[name] === ""
      ? `${name} isn't set, but other email settings are. Set all four, or none for a site without emails`
      : `${name} must be ${EMAIL_RULES[name]}`,
  );
  return { email, problems };
}

/** The host in the address and the Worker's name, or both empty. */
function readAddress(address: string, isListed: boolean) {
  const host = isListed
    ? (SIMPLE_ADDRESS.exec(address) ?? OWN_DOMAIN.exec(address))?.[1]
    : ADDRESS.exec(address)?.[1];
  if (!host) return { host: "", name: "" };
  if (!isOwnDomain(host)) return { host, name: host.split(".")[0] };
  return { host, name: host.replaceAll(".", "-") };
}

/** The settings, or everything that is wrong with them. */
export function readSettings(
  env: Environment,
): { settings: Settings } | { problems: string[] } {
  const values = Object.fromEntries(
    // GitHub gives an empty value for a secret that isn't set.
    NAMES.map((name) => [name, env[name]?.trim() ? env[name] : ""]),
  ) as Record<(typeof NAMES)[number], string>;

  const accounts = readSwitch(env, "ORGANISER_ACCOUNTS");
  const listed = readSwitch(env, "SITE_LISTED");

  const { host, name } = readAddress(values.PREVIEW_URL, listed.isOn);

  const problems = NAMES.flatMap((setting) => {
    const value = values[setting];
    if (value === "") return [`${setting} isn't set`];
    if (setting === "PREVIEW_URL" && listed.isOn) {
      return host
        ? []
        : [
            `${setting} must be https://<your domain> or https://<name>.<account>.workers.dev and nothing more, in small letters`,
          ];
    }
    if (setting === "PREVIEW_URL" && !endsRandomly(name)) {
      return [
        `${setting} must be https://<name>.<account>.workers.dev and nothing more. The name has at most 63 small letters, digits and dashes, and ends in at least 16 random characters (0-9 and a-f, at least 6 different ones)`,
      ];
    }
    if (setting === "SUPABASE_PROJECT_REF") {
      return problemWithProjectRef(value) ?? [];
    }
    if (
      setting === "SUPABASE_PUBLISHABLE_KEY" &&
      !/^sb_publishable_\S+$/.test(value)
    ) {
      return [
        `${setting} must start with sb_publishable_ and have no spaces or line breaks. A secret key must never reach the site`,
      ];
    }
    if (/\s/.test(value)) {
      return [`${setting} must have no spaces or line breaks`];
    }
    return [];
  });

  const { email, problems: emailProblems } = readEmailSettings(env, host);
  problems.push(...emailProblems);

  problems.push(...accounts.problems, ...listed.problems);
  if (listed.isOn && !email) {
    problems.push(
      "SITE_LISTED can be on only with the email settings: reports about wrong events couldn't reach you",
    );
  }

  if (listed.isOn && !accounts.isOn) {
    problems.push(
      "SITE_LISTED can be on only with ORGANISER_ACCOUNTS: you couldn't open your pages to close reports or hide events",
    );
  }

  return problems.length > 0
    ? { problems }
    : {
        settings: {
          ...values,
          host,
          name,
          hasAccounts: accounts.isOn,
          isListed: listed.isOn,
          email,
        },
      };
}

/** The built configuration, changed so that it publishes at the address. */
export function publishedConfiguration(
  built: Record<string, unknown>,
  { name, host }: Pick<Settings, "name" | "host">,
): Record<string, unknown> {
  // `preview_urls` would give every version an address of its own.
  const changed = { ...built, name, preview_urls: false };
  return isOwnDomain(host)
    ? {
        ...changed,
        workers_dev: false,
        routes: [{ pattern: host, custom_domain: true }],
      }
    : { ...changed, workers_dev: true };
}
