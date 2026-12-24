// Puts the site and its database changes online, for the pipeline only:
// `node scripts/deploy.ts`, after `npm run build`. Stops at the first failure.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { EMAIL_SETTING_NAMES } from "../app/domain/email-settings.ts";
import { checkSiteUntilFine } from "./check-site.ts";
import {
  type Environment,
  NO_EMAIL_SECRETS,
  publishedConfiguration,
  readSettings,
  type Settings,
} from "./deployment-settings.ts";

/** A script for Node.js with its arguments. */
export type Command = { args: string[]; env: Environment; cwd: string };
export type CommandResult = { exitCode: number; output: string };

const REPOSITORY = fileURLToPath(new URL("..", import.meta.url));
const SUPABASE = join(REPOSITORY, "node_modules/supabase/dist/supabase.js");
const WRANGLER = join(REPOSITORY, "node_modules/wrangler/bin/wrangler.js");

// Everything these tools read from the environment, our settings included.
const TOOL_SETTING = /^(PREVIEW|CLOUDFLARE|CF|WRANGLER|SUPABASE)_/i;
const isSetting = (name: string) =>
  TOOL_SETTING.test(name) ||
  ["ORGANISER_ACCOUNTS", "SITE_LISTED"].includes(name.toUpperCase()) ||
  EMAIL_SETTING_NAMES.some((setting) => setting === name.toUpperCase());

/** Runs a command without a shell and collects what it prints. */
export function runCommand({
  args,
  env,
  cwd,
}: Command): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    // Kept apart, because a warning could tear a secret in two, and then it
    // wouldn't be found and hidden.
    let output = "";
    let warnings = "";
    child.stdout.setEncoding("utf8").on("data", (text) => (output += text));
    child.stderr.setEncoding("utf8").on("data", (text) => (warnings += text));
    child.on("error", reject);
    child.on("close", (code) =>
      resolve({
        exitCode: code ?? 1,
        output: [output, warnings].filter(Boolean).join("\n"),
      }),
    );
  });
}

/** Returns the exit code: 0 when the new version is online and fine. */
export async function deploy({
  env,
  run,
  checkSite,
  print,
  root = REPOSITORY,
}: {
  env: Environment;
  run: (command: Command) => Promise<CommandResult>;
  checkSite: (url: string, isListed: boolean) => Promise<string[]>;
  print: (text: string) => void;
  root?: string;
}): Promise<0 | 1> {
  const result = readSettings(env);
  if ("problems" in result) {
    print("Failed: checking the settings. Nothing online has changed.");
    result.problems.forEach((problem) => print(`- ${problem}`));
    return 1;
  }
  const { settings } = result;
  const say = (text: string) => print(withoutSecrets(text, settings));

  if (env.GITHUB_ACTIONS === "true") {
    // GitHub hides whole secrets by itself, but not parts of them. It removes
    // these lines from the log.
    print(`::add-mask::${settings.host}`);
    print(`::add-mask::${settings.name}`);
  }

  let built: Record<string, unknown>;
  try {
    const file = join(root, "build/server/wrangler.json");
    built = JSON.parse(await readFile(file, "utf8"));
  } catch {
    say(
      "Failed: finding the built site. Nothing online has changed. Run `npm run build` first.",
    );
    return 1;
  }

  say(
    settings.email
      ? "The site will send emails about sent events."
      : "The site will send no emails: none of the email settings is set.",
  );
  say(
    settings.hasAccounts
      ? "Organisers can sign in."
      : "Organisers can't sign in: ORGANISER_ACCOUNTS isn't on.",
  );

  say(
    settings.isListed
      ? "Search engines may list the site."
      : "Search engines are told not to list the site: SITE_LISTED isn't on.",
  );

  const commonEnv = Object.fromEntries(
    Object.entries(env).filter(([name]) => !isSetting(name)),
  );
  // Neither tool sends usage reports.
  commonEnv.DO_NOT_TRACK = "1";

  /** Runs a command, shows its output and says whether it worked. */
  const works = async (command: Command) => {
    const { exitCode, output } = await run(command);
    if (output) say(output);
    return exitCode === 0;
  };

  // The tool reads `.env` files in the repository and has no switch against
  // it. They could bring back settings, so it works on a copy without them.
  const supabase = (...args: string[]) =>
    withFolder("database-", async (folder) => {
      await cp(join(root, "supabase"), join(folder, "supabase"), {
        recursive: true,
        filter: (path) => !basename(path).startsWith("."),
      });
      return works({
        args: [SUPABASE, ...args],
        env: {
          ...commonEnv,
          SUPABASE_ACCESS_TOKEN: settings.SUPABASE_ACCESS_TOKEN,
        },
        cwd: folder,
      });
    });
  const remote = `--remote=${settings.SUPABASE_PROJECT_REF}`;

  const steps = [
    {
      name: "applying the database changes",
      start: () => supabase("db", "push", "--yes", remote),
      afterFailure:
        "The site online hasn't changed. The database may already have some of the changes.",
    },
    {
      name: "updating the site's key",
      start: () => supabase("db", "query", "--yes", remote, keyChange(settings)),
      afterFailure:
        "The site online hasn't changed. The database has its changes, and may already refuse the key of the site online.",
    },
    {
      name: "publishing the site",
      start: () =>
        publish(built, settings, root, (args) =>
          works({
            args: [WRANGLER, ...args],
            env: {
              ...commonEnv,
              WRANGLER_SEND_METRICS: "false",
              CLOUDFLARE_ACCOUNT_ID: settings.CLOUDFLARE_ACCOUNT_ID,
              CLOUDFLARE_API_TOKEN: settings.CLOUDFLARE_API_TOKEN,
            },
            cwd: root,
          }),
        ),
      afterFailure:
        "The site online may already have changed: Cloudflare's dashboard shows which version is in use. If SITE_KEY was replaced or removed, the old site can't send emails or take decisions until a deployment works.",
    },
  ];

  for (const { name, start, afterFailure } of steps) {
    say(`Now: ${name}`);
    let failed: boolean;
    try {
      failed = !(await start());
    } catch (error) {
      say(messageOf(error));
      failed = true;
    }
    if (failed) {
      say(`Failed: ${name}. ${afterFailure}`);
      return 1;
    }
  }

  say("Now: checking the site online");
  let problems: string[];
  try {
    problems = await checkSite(`https://${settings.host}`, settings.isListed);
  } catch (error) {
    problems = [messageOf(error)];
  }
  if (problems.length > 0) {
    say(
      "Failed: checking the site online. The new version is already online, but:",
    );
    problems.forEach((problem) => say(`- ${problem}`));
    return 1;
  }
  say("Done: the new version is online and fine.");
  return 0;
}

/** Writes the two files that publishing needs, and always removes them. */
async function publish(
  built: Record<string, unknown>,
  settings: Settings,
  root: string,
  wrangler: (args: string[]) => Promise<boolean>,
): Promise<boolean> {
  // Beside the built one, because the paths in it are relative.
  const configuration = join(root, "build/server/wrangler.published.json");
  try {
    return await withFolder("deployment-", async (folder) => {
      const secrets = join(folder, "secrets.json");
      await writeFile(
        secrets,
        JSON.stringify({
          SUPABASE_URL: `https://${settings.SUPABASE_PROJECT_REF}.supabase.co`,
          SUPABASE_PUBLISHABLE_KEY: settings.SUPABASE_PUBLISHABLE_KEY,
          // Wrangler keeps a secret that isn't in the file, so without emails
          // each is replaced.
          ...(settings.email ?? NO_EMAIL_SECRETS),
          ORGANISER_ACCOUNTS: settings.hasAccounts ? "on" : "off",
          SITE_LISTED: settings.isListed ? "on" : "off",
        }),
        { mode: 0o600 },
      );
      await writeFile(
        configuration,
        JSON.stringify(publishedConfiguration(built, settings)),
      );
      // Instead of the `.env` files in the repository, which could bring back
      // settings. It has to exist: Node.js reads this argument too.
      const noSettings = join(folder, "empty.env");
      await writeFile(noSettings, "");
      return wrangler([
        "deploy",
        "--config",
        configuration,
        "--secrets-file",
        secrets,
        "--env-file",
        noSettings,
      ]);
    });
  } finally {
    await rm(configuration, { force: true });
  }
}

/** Gives a new temporary folder, and removes it afterwards in any case. */
async function withFolder<T>(
  prefix: string,
  work: (folder: string) => Promise<T>,
): Promise<T> {
  // Only the current user can open a folder that mkdtemp makes.
  const folder = await mkdtemp(join(tmpdir(), prefix));
  try {
    return await work(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** The SHA-256 of a text: all that the database gets of it. */
const hashOf = (text: string) =>
  createHash("sha256").update(text).digest("hex");

/** The database compares the address in small letters. */
const adminHash = (address: string) => hashOf(address.toLowerCase());

/**
 * SQL, as one statement, after which only this deployment's key works, or none,
 * and only its admin opens the admin's pages. Without accounts nobody does.
 */
function keyChange({ email, hasAccounts }: Settings): string {
  if (!email) {
    return "with removed as (delete from public.site_keys) select public.set_site_admin(null)";
  }
  const admin = hasAccounts ? `'${adminHash(email.ADMIN_EMAIL)}'` : "null";
  return `select public.set_site_key('${hashOf(email.SITE_KEY)}'), public.set_site_admin(${admin})`;
}

function withoutSecrets(
  text: string,
  { email, ...settings }: Settings,
): string {
  // Empty for a domain of our own.
  const account = settings.host.startsWith(`${settings.name}.`)
    ? settings.host.slice(settings.name.length + 1)
    : "";
  const forEmails = email
    ? [
        ...Object.values(email),
        hashOf(email.SITE_KEY),
        adminHash(email.ADMIN_EMAIL),
      ]
    : [];
  return (
    [...Object.values(settings), account, ...forEmails]
      // Neither what is on or off, nor nothing.
      .filter((value): value is string => typeof value === "string" && value !== "")
      // The longest first: a shorter one may be a part of it.
      .sort((a, b) => b.length - a.length)
      .reduce((hidden, secret) => hidden.replaceAll(secret, "***"), text)
  );
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Not `import.meta.main`: Node.js 24.0 and 24.1 don't have it, and the script
// would then do nothing and report success.
const started = process.argv[1];
if (started && realpathSync(started) === fileURLToPath(import.meta.url)) {
  process.exitCode = await deploy({
    env: process.env,
    run: runCommand,
    checkSite: (url, isListed) =>
      checkSiteUntilFine(url, { isListed, waitMs: 10_000 }),
    print: console.log,
  });
}
