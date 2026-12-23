// The settings of a deployment. They are secrets, the address too, so no
// message repeats a value.

const NAMES = [
  "PREVIEW_URL",
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_API_TOKEN",
  "SUPABASE_PROJECT_REF",
  "SUPABASE_ACCESS_TOKEN",
  "SUPABASE_PUBLISHABLE_KEY",
] as const;

export type Environment = Record<string, string | undefined>;

export type Settings = Record<(typeof NAMES)[number], string> & {
  /** `<name>.<account>.workers.dev` */
  host: string;
  /** The Worker's name. */
  name: string;
};

// Compared as written, not as a parsed URL: that would silently drop a line
// break or the usual port.
const ADDRESS =
  /^https:\/\/((?=[a-z0-9-]{16,63}\.)[a-z0-9][a-z0-9-]*\.[a-z0-9-]+\.workers\.dev)\/?$/;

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

/** The settings, or everything that is wrong with them. */
export function readSettings(
  env: Environment,
): { settings: Settings } | { problems: string[] } {
  const values = Object.fromEntries(
    // GitHub gives an empty value for a secret that isn't set.
    NAMES.map((name) => [name, env[name]?.trim() ? env[name] : ""]),
  ) as Record<(typeof NAMES)[number], string>;

  const host = ADDRESS.exec(values.PREVIEW_URL)?.[1] ?? "";
  const name = host.split(".")[0];

  const problems = NAMES.flatMap((setting) => {
    const value = values[setting];
    if (value === "") return [`${setting} isn't set`];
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

  return problems.length > 0
    ? { problems }
    : { settings: { ...values, host, name } };
}

/** The built configuration, changed so that it publishes at the address. */
export function publishedConfiguration(
  built: Record<string, unknown>,
  name: string,
): Record<string, unknown> {
  // `preview_urls` would give every version an address of its own.
  return { ...built, name, workers_dev: true, preview_urls: false };
}
