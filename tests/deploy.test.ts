import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseEnv } from "node:util";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { parseEmailSettings } from "../app/domain/email-settings";
import { SOURCES } from "../collector/sources";
import {
  type Command,
  type CommandResult,
  deploy,
  runCommand,
} from "../scripts/deploy";
import {
  publishedConfiguration,
  readSettings,
} from "../scripts/deployment-settings";

// All made up.
const NAME = "kids-events-0123456789abcdef0123";
const HOST = `${NAME}.example-account.workers.dev`;
const SETTINGS = {
  PREVIEW_URL: `https://${HOST}`,
  CLOUDFLARE_ACCOUNT_ID: "made-up-cloudflare-account",
  CLOUDFLARE_API_TOKEN: "made-up-cloudflare-token",
  SUPABASE_PROJECT_REF: "madeupprojectref1234",
  SUPABASE_ACCESS_TOKEN: "made-up-supabase-token",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_made-up_key",
};

const EMAIL_SETTINGS = {
  SITE_KEY: "made-up-site-key-0123456789-abcdefghij",
  RESEND_API_KEY: "re_made_up_key",
  EMAIL_FROM: "events@mail.example.test",
  ADMIN_EMAIL: "owner@example.test",
};
// Worked out apart from the script, with `openssl dgst -sha256`.
const KEY_HASH =
  "f23fd08c922fdf5f987e67886962732ed046f9e1d26b67266404fbc5073f675d";

function problemsWith(changed: Record<string, string | undefined>) {
  const result = readSettings({ ...SETTINGS, ...changed });
  return "problems" in result ? result.problems : [];
}

test("the Worker's name and host come from the address", () => {
  expect(readSettings(SETTINGS)).toEqual({
    settings: { ...SETTINGS, host: HOST, name: NAME, hasAccounts: false, isListed: false },
  });
});

test.each([
  ["one slash at the end", `https://${HOST}/`],
  ["exactly 16 random characters", "https://a-0123456789abcdef.b.workers.dev"],
  [
    "a name of 63 characters",
    `https://${"a".repeat(47)}0123456789abcdef.b.workers.dev`,
  ],
  [
    "6 different ones among the random characters",
    "https://kids-0123450000000000.b.workers.dev",
  ],
])("an address with %s is accepted", (_, address) => {
  expect(problemsWith({ PREVIEW_URL: address })).toEqual([]);
});

test.each([
  ["without HTTPS", `http://${HOST}`],
  ["without a scheme", HOST],
  ["with no random part", "https://kids-events.example-account.workers.dev"],
  [
    "with 15 random characters",
    "https://kids-events-123456789abcdef.example-account.workers.dev",
  ],
  [
    "with the random part first",
    "https://0123456789abcdef0123-kids.example-account.workers.dev",
  ],
  [
    "with the random part in the account",
    "https://kids.example-0123456789abcdef.workers.dev",
  ],
  ["on another domain", `https://${NAME}.example.com`],
  ["on a domain that only looks right", `https://${HOST}.example.com`],
  ["without an account", `https://${NAME}.workers.dev`],
  ["with one part too many", `https://www.${HOST}`],
  [
    "with a name of 64 characters",
    `https://${"a".repeat(48)}0123456789abcdef.b.workers.dev`,
  ],
  [
    "that ends in the same character 16 times",
    "https://kids-0000000000000000.example-account.workers.dev",
  ],
  [
    "with 5 different ones among the random characters",
    "https://kids-abcdef0123400000000000.example-account.workers.dev",
  ],
  ["starting with a dash", `https://-${HOST}`],
  ["with capital letters", `https://${HOST.toUpperCase()}`],
  ["with an underscore", `https://kids_${HOST}`],
  ["with a user", `https://someone@${HOST}`],
  ["with a user and password", `https://someone:word@${HOST}`],
  ["with a port", `https://${HOST}:8443`],
  ["with the usual port", `https://${HOST}:443`],
  ["with a path", `https://${HOST}/events`],
  ["with two slashes at the end", `https://${HOST}//`],
  ["with a query", `https://${HOST}?a=b`],
  ["with an empty query", `https://${HOST}?`],
  ["with a hash", `https://${HOST}#a`],
  ["with a line break at the end", `https://${HOST}\n`],
  ["with a space before it", ` https://${HOST}`],
])("an address %s is refused without repeating it", (_, address) => {
  const problems = problemsWith({ PREVIEW_URL: address });

  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain("PREVIEW_URL");
  expect(problems[0]).not.toContain(address.trim());
  expect(problems[0]).not.toContain("example-account");
  expect(problems[0]).not.toContain("0123456789abcdef");
});

test("all missing settings are named at once", () => {
  expect(readSettings({})).toEqual({
    problems: Object.keys(SETTINGS).map((name) => `${name} isn't set`),
  });
});

test.each(["", "  ", undefined])("the value %j counts as missing", (value) => {
  expect(problemsWith({ CLOUDFLARE_API_TOKEN: value })).toEqual([
    "CLOUDFLARE_API_TOKEN isn't set",
  ]);
});

test("missing and unsafe settings are reported together", () => {
  const problems = problemsWith({
    PREVIEW_URL: "https://kids-events.example-account.workers.dev",
    SUPABASE_ACCESS_TOKEN: "",
  });

  expect(problems).toHaveLength(2);
  expect(problems.join()).toContain("PREVIEW_URL");
  expect(problems.join()).toContain("SUPABASE_ACCESS_TOKEN isn't set");
});

test.each([
  ["a privileged key", "sb_secret_made-up"],
  ["an old kind of key", "eyJhbGciOiJIUzI1NiJ9.made.up"],
  ["only the beginning of a key", "sb_publishable_"],
])("%s can't be the site's key", (_, key) => {
  const problems = problemsWith({ SUPABASE_PUBLISHABLE_KEY: key });

  expect(problems).toHaveLength(1);
  expect(problems[0]).toMatch(/^SUPABASE_PUBLISHABLE_KEY must/);
  expect(problems[0]).not.toContain("made");
});

test.each([
  "postgresql://user:word@db.example.com/postgres",
  "https://example.com",
  "madeupprojectref123",
  "madeupprojectref12345",
  "MADEUPPROJECTREF1234",
  "madeupprojectref-123",
  "madeupprojectref1234\n",
])("%j isn't a project ID", (value) => {
  const problems = problemsWith({ SUPABASE_PROJECT_REF: value });

  expect(problems).toHaveLength(1);
  expect(problems[0]).toMatch(/^SUPABASE_PROJECT_REF must/);
  expect(problems[0]).not.toContain(value.trim());
});

test("with all email settings, the site also gets its own address", () => {
  // A slash at the end would double the one in the links.
  const PREVIEW_URL = `https://${HOST}/`;

  expect(
    readSettings({ ...SETTINGS, ...EMAIL_SETTINGS, PREVIEW_URL }),
  ).toEqual({
    settings: {
      ...SETTINGS,
      PREVIEW_URL,
      host: HOST,
      name: NAME,
      hasAccounts: false, isListed: false,
      email: { ...EMAIL_SETTINGS, SITE_URL: `https://${HOST}` },
    },
  });
});

test("the service and the address of emails can't be set apart", () => {
  const result = readSettings({
    ...SETTINGS,
    ...EMAIL_SETTINGS,
    SITE_URL: "https://elsewhere.example.test",
    EMAIL_API_URL: "https://elsewhere.example.test",
  });

  expect(JSON.stringify(result)).not.toContain("elsewhere");
});

test.each(Object.keys(EMAIL_SETTINGS))(
  "when only %s is missing, it is named",
  (name) => {
    for (const value of ["", "  ", undefined, "off"]) {
      expect(problemsWith({ ...EMAIL_SETTINGS, [name]: value })).toEqual([
        `${name} isn't set, but other email settings are. Set all four, or none for a site without emails`,
      ]);
    }
  },
);

test("missing, invalid and other settings are reported together", () => {
  const problems = problemsWith({
    PREVIEW_URL: "",
    SITE_KEY: "short",
    ADMIN_EMAIL: EMAIL_SETTINGS.ADMIN_EMAIL,
  });

  expect(problems.map((problem) => problem.split(" ")[0])).toEqual([
    "PREVIEW_URL",
    "SITE_KEY",
    "RESEND_API_KEY",
    "EMAIL_FROM",
  ]);
});

test.each([
  ["SITE_KEY", "x7".repeat(15)],
  ["SITE_KEY", `${EMAIL_SETTINGS.SITE_KEY}\n`],
  ["SITE_KEY", "another-local-only-key-0123456789-0123456789"],
  ["RESEND_API_KEY", "sk_made_up_key"],
  ["RESEND_API_KEY", `${EMAIL_SETTINGS.RESEND_API_KEY}\n`],
  ["EMAIL_FROM", "Someone <events@mail.example.test>"],
  ["EMAIL_FROM", "mail.example.test"],
  ["ADMIN_EMAIL", "owner@example.test, other@example.test"],
  ["ADMIN_EMAIL", `${EMAIL_SETTINGS.ADMIN_EMAIL}\n`],
])("a wrong %s is refused without repeating it: %j", (name, value) => {
  const problems = problemsWith({ ...EMAIL_SETTINGS, [name]: value });

  expect(problems).toHaveLength(1);
  expect(problems[0].startsWith(`${name} must`)).toBe(true);
  expect(problems[0]).not.toContain(value.trim());
  expect(problems[0]).not.toContain("example.test");
});

test("only the beginning of a key isn't a key for emails", () => {
  const problems = problemsWith({ ...EMAIL_SETTINGS, RESEND_API_KEY: "re_" });

  expect(problems).toHaveLength(1);
  expect(problems[0]).toMatch(/^RESEND_API_KEY must/);
});

test("the site's key for local development is refused: it is public", () => {
  const { SITE_KEY } = parseEnv(readFileSync(".env.example", "utf8"));

  const problems = problemsWith({ ...EMAIL_SETTINGS, SITE_KEY });

  expect(problems).toHaveLength(1);
  expect(problems[0]).toMatch(/^SITE_KEY must/);
  expect(problems[0]).not.toContain(SITE_KEY);
});

// A tool would drop the line break, and what it then prints wouldn't be found
// when the log is searched for the value.
test.each([
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_API_TOKEN",
  "SUPABASE_ACCESS_TOKEN",
  "SUPABASE_PUBLISHABLE_KEY",
] as const)("%s can't contain a line break", (name) => {
  const problems = problemsWith({ [name]: `${SETTINGS[name]}\n` });

  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain(name);
  expect(problems[0]).not.toContain(SETTINGS[name]);
});

test("only the name and the address's switch differ from the build", () => {
  const built = {
    name: "kids-events",
    main: "index.js",
    workers_dev: false,
    preview_urls: false,
    assets: { directory: "../client" },
  };

  expect(publishedConfiguration(built, { name: NAME, host: HOST })).toEqual({
    ...built,
    name: NAME,
    workers_dev: true,
  });
});

test("versions get no address of their own, whatever was built", () => {
  const published = publishedConfiguration({ preview_urls: true }, { name: NAME, host: HOST });

  expect(published.preview_urls).toBe(false);
});

test("running Wrangler by hand gives no public address", () => {
  const configuration = readFileSync("wrangler.jsonc", "utf8");

  expect(configuration).toMatch(/^ {2}"workers_dev": false,$/m);
  expect(configuration).toMatch(/^ {2}"preview_urls": false,$/m);
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
  expect(Object.values(scripts).join()).not.toContain("wrangler deploy");
});

test("Cloudflare's logs don't keep what comes after the ? in an address", () => {
  // The address of a filtered list holds a child's age.
  const configuration = readFileSync("wrangler.jsonc", "utf8");

  expect(configuration).toMatch(
    /^ {2}"observability": \{ "enabled": true, "redact_query_string": true \},$/m,
  );
  const observability = { enabled: true, redact_query_string: true };
  expect(publishedConfiguration({ observability }, { name: NAME, host: HOST })).toMatchObject({
    observability,
  });
});

// From here on: the steps. Nothing online is called, the commands are played.

const PROJECT = SETTINGS.SUPABASE_PROJECT_REF;
const REMOTE = `--remote=${PROJECT}`;
const SECRET_TEXTS = [
  ...Object.values(SETTINGS),
  HOST,
  NAME,
  ...Object.values(EMAIL_SETTINGS),
  KEY_HASH,
];
const DATABASE_CHANGES = "db push";
const SITE_KEY_CHANGE = "db query";
const REMOVE_KEY =
  "with removed as (delete from public.site_keys) select public.set_site_admin(null)";
const PUBLISHING = "deploy --config";

const BUILT_FILE = "build/server/wrangler.json";
const BUILT = { name: "kids-events", main: "index.js", workers_dev: false };

const NO_EMAIL_SETTINGS = {
  SITE_KEY: "off",
  RESEND_API_KEY: "off",
  EMAIL_FROM: "off",
  ADMIN_EMAIL: "off",
  SITE_URL: "off",
};

const DATABASE_FILES = [
  "supabase/config.jsonc",
  "supabase/migrations/1_first.sql",
  "supabase/seed.sql",
];

let root: string;

/** While set, removing a matching path fails. */
let unremovable: RegExp | undefined;
vi.mock("node:fs/promises", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...original,
    rm: async (...args: Parameters<typeof original.rm>) => {
      if (unremovable?.test(String(args[0]))) throw new Error("It's in use");
      return original.rm(...args);
    },
  };
});

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "deploy-test-"));
  mkdirSync(join(root, "build/server"), { recursive: true });
  writeFileSync(join(root, BUILT_FILE), JSON.stringify(BUILT));
  mkdirSync(join(root, "supabase/migrations"), { recursive: true });
  for (const file of [...DATABASE_FILES, ".env", "supabase/.env.local"]) {
    writeFileSync(join(root, file), "made up");
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
  unremovable = undefined;
  rmSync(root, { recursive: true, force: true });
});

type Played = {
  env?: Record<string, string | undefined>;
  /** What a command does, chosen by the beginning of its arguments. */
  answers?: Record<string, () => CommandResult>;
  check?: () => string[];
};

/** Runs a deployment and collects all it did. */
async function play({ env = {}, answers = {}, check = () => [] }: Played = {}) {
  // With the files that were in the command's folder.
  const commands: (Command & { line: string; files: string[] })[] = [];
  const checked: string[] = [];
  const checkedAsListed: boolean[] = [];
  const printed: string[] = [];
  /** The files that exist only while the site is published. */
  let published = {
    file: "",
    folder: "",
    configuration: {},
    secrets: {},
    envFile: "not read",
  };
  let secretsMode = 0;

  const exitCode = await deploy({
    root,
    env: { ...SETTINGS, ...env },
    print: (text) => printed.push(text),
    checkSite: async (url, isListed) => {
      checked.push(url);
      checkedAsListed.push(isListed);
      return check();
    },
    run: async (command) => {
      const line = command.args.slice(1).join(" ");
      const files = readdirSync(command.cwd, { recursive: true })
        .map((file) => String(file).replaceAll("\\", "/"))
        .filter((file) => statSync(join(command.cwd, file)).isFile())
        .sort();
      commands.push({ ...command, line, files });
      if (line.startsWith(PUBLISHING)) {
        const [, , , configuration, , file] = command.args;
        published = {
          file,
          folder: dirname(configuration),
          configuration: JSON.parse(readFileSync(configuration, "utf8")),
          secrets: JSON.parse(readFileSync(file, "utf8")),
          envFile: readFileSync(command.args.at(-1)!, "utf8"),
        };
        secretsMode = statSync(file).mode & 0o777;
      }
      const answer = Object.entries(answers).find(([start]) =>
        line.startsWith(start),
      )?.[1];
      return answer?.() ?? { exitCode: 0, output: "" };
    },
  });

  return {
    exitCode,
    commands,
    checked,
    checkedAsListed,
    printed,
    log: printed.join("\n"),
    published,
    secretsMode,
  };
}

const failing = (): CommandResult => ({ exitCode: 1, output: "It broke" });

function expectNothingLeft({ published }: { published: { file: string } }) {
  expect(published.file).not.toBe("");
  expect(existsSync(published.file)).toBe(false);
  expect(existsSync(dirname(published.file))).toBe(false);
  expect(readdirSync(join(root, "build/server"))).toEqual(["wrangler.json"]);
}

test("database changes, site and check follow in this order", async () => {
  const { exitCode, commands, checked, published } = await play({
    // What the tool says when there is nothing new.
    answers: {
      [DATABASE_CHANGES]: () => ({
        exitCode: 0,
        output: "Remote database is up to date.",
      }),
    },
  });

  expect(exitCode).toBe(0);
  expect(commands.map(({ args }) => args.slice(1))).toEqual([
    ["db", "push", "--yes", REMOTE],
    ["db", "query", "--yes", REMOTE, REMOVE_KEY],
    [
      "deploy",
      "--config",
      join(root, "build/server/wrangler.published.json"),
      "--secrets-file",
      published.file,
      "--env-file",
      join(dirname(published.file), "empty.env"),
    ],
  ]);
  expect(checked).toEqual([`https://${HOST}`]);
});

test("the tools are the installed ones", async () => {
  const { commands } = await play();

  const tools = commands.map(({ args }) => args[0].replaceAll("\\", "/"));
  expect(tools[0]).toMatch(/node_modules\/supabase\/dist\/supabase\.js$/);
  expect(tools[1]).toBe(tools[0]);
  expect(tools[2]).toMatch(/node_modules\/wrangler\/bin\/wrangler\.js$/);
  expect(tools.every((tool) => existsSync(tool))).toBe(true);
});

// Both tools read `.env` files, which could change the project or the name.
test("the database tool works on a copy without .env files", async () => {
  const { commands } = await play();

  for (const { cwd, files } of commands.slice(0, 2)) {
    expect(files).toEqual(DATABASE_FILES);
    expect(existsSync(cwd)).toBe(false);
  }
});

test("Wrangler gets an empty file instead of the .env files", async () => {
  const { commands, published } = await play();

  expect(commands[2].cwd).toBe(root);
  expect(commands[2].args.at(-2)).toBe("--env-file");
  expect(published.envFile).toBe("");
});

test("each tool gets only the secrets that it needs", async () => {
  const { commands } = await play({
    env: {
      PATH: "/usr/bin",
      // Would publish under another name, or send the token elsewhere.
      WRANGLER_CI_OVERRIDE_NAME: "kids-events",
      CLOUDFLARE_API_BASE_URL: "https://example.com",
      SUPABASE_DB_PASSWORD: "made-up-password",
      ...EMAIL_SETTINGS,
      SITE_URL: "https://example.com",
      EMAIL_API_URL: "https://example.com",
    },
  });

  const forDatabase = {
    PATH: "/usr/bin",
    DO_NOT_TRACK: "1",
    SUPABASE_ACCESS_TOKEN: SETTINGS.SUPABASE_ACCESS_TOKEN,
  };
  expect(commands.map(({ env }) => env)).toEqual([
    forDatabase,
    forDatabase,
    {
      PATH: "/usr/bin",
      DO_NOT_TRACK: "1",
      WRANGLER_SEND_METRICS: "false",
      CLOUDFLARE_ACCOUNT_ID: SETTINGS.CLOUDFLARE_ACCOUNT_ID,
      CLOUDFLARE_API_TOKEN: SETTINGS.CLOUDFLARE_API_TOKEN,
    },
  ]);
});

test("only the project's ID and the hash of the key are ever arguments", async () => {
  const { commands } = await play({ env: EMAIL_SETTINGS });

  const lines = commands.map(({ line }) => line).join("\n");
  const allowed = [PROJECT, KEY_HASH];
  for (const secret of SECRET_TEXTS.filter((text) => !allowed.includes(text))) {
    expect(lines).not.toContain(secret);
  }
  expect(commands[2].line).not.toContain(KEY_HASH);
  expect(commands[2].line).not.toContain(PROJECT);
});

test("the site is published with the secret name and its secrets", async () => {
  const { published, secretsMode } = await play();

  expect(published.folder).toBe(join(root, "build/server"));
  expect(published.configuration).toEqual({
    ...BUILT,
    name: NAME,
    workers_dev: true,
    preview_urls: false,
  });
  expect(published.secrets).toEqual({
    SUPABASE_URL: `https://${PROJECT}.supabase.co`,
    SUPABASE_PUBLISHABLE_KEY: SETTINGS.SUPABASE_PUBLISHABLE_KEY,
    ...NO_EMAIL_SETTINGS,
    ORGANISER_ACCOUNTS: "off",
    SITE_LISTED: "off",
  });
  expect(published.file.startsWith(tmpdir())).toBe(true);
  // Windows has no such rights.
  if (process.platform !== "win32") expect(secretsMode).toBe(0o600);
  expectNothingLeft({ published });
});

test("without email settings the site is published, and the log says so", async () => {
  const { exitCode, log } = await play();

  expect(exitCode).toBe(0);
  expect(log).toContain("The site will send no emails");
});

test("with all of them, the site gets them and the database the key's hash", async () => {
  const { exitCode, commands, published, log } = await play({
    env: EMAIL_SETTINGS,
  });

  expect(exitCode).toBe(0);
  expect(published.secrets).toEqual({
    SUPABASE_URL: `https://${PROJECT}.supabase.co`,
    SUPABASE_PUBLISHABLE_KEY: SETTINGS.SUPABASE_PUBLISHABLE_KEY,
    ...EMAIL_SETTINGS,
    SITE_URL: `https://${HOST}`,
    ORGANISER_ACCOUNTS: "off",
    SITE_LISTED: "off",
  });
  // After the migrations, which add the function, and before publishing.
  expect(commands.map(({ line }) => line.split(" --")[0])).toEqual([
    DATABASE_CHANGES,
    SITE_KEY_CHANGE,
    "deploy",
  ]);
  expect(commands[1].args.slice(1)).toEqual([
    "db",
    "query",
    "--yes",
    REMOTE,
    `select public.set_site_key('${KEY_HASH}'), public.set_site_admin(null)`,
  ]);
  expect(log).toContain("The site will send emails");
  for (const secret of SECRET_TEXTS) expect(log).not.toContain(secret);
  expectNothingLeft({ published });
});

test("organisers can sign in only if the setting says so, and the log says it", async () => {
  for (const [value, published, said] of [
    ["on", "on", "Organisers can sign in."],
    ["off", "off", "Organisers can't sign in"],
    ["", "off", "Organisers can't sign in"],
    [undefined, "off", "Organisers can't sign in"],
  ]) {
    const result = await play({ env: { ORGANISER_ACCOUNTS: value } });
    expect(result.exitCode).toBe(0);
    expect(result.published.secrets).toMatchObject({
      ORGANISER_ACCOUNTS: published,
    });
    // The value isn't a secret, so no word of the log is hidden for it.
    expect(result.log).toContain(said);
    expect(result.log).toContain("online");
    for (const { env } of result.commands) {
      expect(env).not.toHaveProperty("ORGANISER_ACCOUNTS");
    }
  }
});

test("the database knows the admin only if there are accounts and emails", async () => {
  const ADMIN_EMAIL = "Owner@example.test";
  const hash = createHash("sha256").update("owner@example.test").digest("hex");
  const change = async (env: Record<string, string>) => {
    const { exitCode, commands, log } = await play({
      env: { ...EMAIL_SETTINGS, ADMIN_EMAIL, ...env },
    });
    expect(exitCode).toBe(0);
    expect(log).not.toMatch(new RegExp(`${hash}|owner@`, "i"));
    return commands[1].args.at(-1);
  };

  expect(await change({ ORGANISER_ACCOUNTS: "on" })).toBe(
    `select public.set_site_key('${KEY_HASH}'), public.set_site_admin('${hash}')`,
  );
  expect(await change({ ORGANISER_ACCOUNTS: "off" })).toContain(
    "set_site_admin(null)",
  );
  const withoutEmails = Object.fromEntries(
    Object.keys(EMAIL_SETTINGS).map((name) => [name, ""]),
  );
  expect(
    await change({ ORGANISER_ACCOUNTS: "on", ...withoutEmails }),
  ).toBe(REMOVE_KEY);
});

test.each(["yes", "ON", "on\n", "true"])(
  "accounts can't be switched on with %j",
  (value) => {
    expect(problemsWith({ ORGANISER_ACCOUNTS: value })).toEqual([
      "ORGANISER_ACCOUNTS must be on or off, in small letters and without spaces or line breaks",
    ]);
  },
);

describe("a site that search engines may list", () => {
  const LISTED = {
    ...EMAIL_SETTINGS,
    ORGANISER_ACCOUNTS: "on",
    SITE_LISTED: "on",
  };

  test("is published as listed, and the log says so", async () => {
    const { exitCode, published, log, checkedAsListed } = await play({
      env: LISTED,
    });
    expect(exitCode).toBe(0);
    expect(published.secrets).toMatchObject({ SITE_LISTED: "on" });
    expect(log).toContain("Search engines may list the site.");
    expect(checkedAsListed).toEqual([true]);
  });

  test("Nothing set: it isn't listed, and the log says so", async () => {
    const { published, log, checkedAsListed, commands } = await play({
      env: { SITE_LISTED: "" },
    });
    expect(published.secrets).toMatchObject({ SITE_LISTED: "off" });
    expect(log).toContain("Search engines are told not to list the site");
    expect(checkedAsListed).toEqual([false]);
    for (const { env } of commands) {
      expect(env).not.toHaveProperty("SITE_LISTED");
    }
  });

  test("Listed without emails, or an unclear value: refused", () => {
    expect(
      problemsWith({ SITE_LISTED: "on", ORGANISER_ACCOUNTS: "on" }),
    ).toEqual([
      "SITE_LISTED can be on only with the email settings: reports about wrong events couldn't reach you",
    ]);
    expect(problemsWith({ ...EMAIL_SETTINGS, SITE_LISTED: "on" })).toEqual([
      "SITE_LISTED can be on only with ORGANISER_ACCOUNTS: you couldn't open your pages to close reports or hide events",
    ]);
    expect(problemsWith({ SITE_LISTED: "yes" })).toEqual([
      "SITE_LISTED must be on or off, in small letters and without spaces or line breaks",
    ]);
  });

  test("Own domain: published there and nowhere else", async () => {
    const { exitCode, published, log } = await play({
      env: { ...LISTED, PREVIEW_URL: "https://kids.example.org" },
    });
    expect(exitCode).toBe(0);
    expect(published.configuration).toMatchObject({
      name: "kids-example-org",
      workers_dev: false,
      preview_urls: false,
      routes: [{ pattern: "kids.example.org", custom_domain: true }],
    });
    expect(published.secrets).toMatchObject({
      SITE_URL: "https://kids.example.org",
    });
    expect(log).not.toContain("example.org");
    // An empty text to hide would put stars between all letters.
    expect(log).toContain("Done: the new version is online and fine.");
  });

  test("a simple name at Cloudflare is accepted", () => {
    expect(
      readSettings({
        ...SETTINGS,
        ...LISTED,
        PREVIEW_URL: "https://events.example.workers.dev",
      }),
    ).toMatchObject({
      settings: { name: "events", host: "events.example.workers.dev" },
    });
  });

  test.each([
    "http://example.org",
    "https://example.org/x",
    "https://example",
    "https://example.org:8443",
    "https://Example.org",
    "https://a.b.c.workers.dev",
    "https://-a.example.org",
    "https://example.org\n",
  ])("the address %j is refused without repeating it", (address) => {
    const problems = problemsWith({ ...LISTED, PREVIEW_URL: address });
    expect(problems).toEqual([
      "PREVIEW_URL must be https://<your domain> or https://<name>.<account>.workers.dev and nothing more, in small letters",
    ]);
  });

  test("an own domain needs a listed site", () => {
    expect(
      problemsWith({ ...EMAIL_SETTINGS, PREVIEW_URL: "https://example.org" }),
    ).toHaveLength(1);
  });
});

test("secrets that are all `off` count as none", async () => {
  const { exitCode, commands, published, log } = await play({
    env: Object.fromEntries(
      Object.keys(EMAIL_SETTINGS).map((name) => [name, "off"]),
    ),
  });

  expect(exitCode).toBe(0);
  expect(log).toContain("The site will send no emails");
  expect(published.secrets).toMatchObject(NO_EMAIL_SETTINGS);
  expect(commands[1].args.at(-1)).toBe(REMOVE_KEY);
});

test("a replaced key gives the database another hash", async () => {
  const { commands } = await play({
    env: {
      ...EMAIL_SETTINGS,
      SITE_KEY: "another-made-up-site-key-0123456789-ab",
    },
  });

  expect(commands[1].args.at(-1)).toBe(
    "select public.set_site_key('b485e334691db3531cffcc2fd309535dfb9ad93616b63ab2992888f60b77b7c2'), public.set_site_admin(null)",
  );
});

test("removed email settings also leave the site, and the key the database", async () => {
  // Wrangler keeps a secret that isn't in the file, so each is switched off.
  const { commands, published } = await play({
    env: Object.fromEntries(
      Object.keys(EMAIL_SETTINGS).map((name) => [name, ""]),
    ),
  });

  expect(published.secrets).toMatchObject(NO_EMAIL_SETTINGS);
  expect(parseEmailSettings(published.secrets)).toEqual({
    settings: null,
    wrong: [],
  });
  expect(commands[1].args.at(-1)).toBe(REMOVE_KEY);
});

test("the published settings are complete for the site", async () => {
  const { published } = await play({ env: EMAIL_SETTINGS });

  expect(parseEmailSettings(published.secrets)).toMatchObject({
    settings: { apiUrl: "https://api.resend.com/emails" },
    wrong: [],
  });
});

test("only some email settings stop it before anything runs", async () => {
  const { exitCode, commands, log } = await play({
    env: { ...EMAIL_SETTINGS, SITE_KEY: "too-short", EMAIL_FROM: "" },
  });

  expect(exitCode).toBe(1);
  expect(commands).toEqual([]);
  expect(log).toContain("Nothing online has changed");
  expect(log).toContain("SITE_KEY must");
  expect(log).toContain("EMAIL_FROM isn't set");
  expect(log).not.toContain("too-short");
  for (const secret of SECRET_TEXTS) expect(log).not.toContain(secret);
});

test.each([
  ["stored", EMAIL_SETTINGS],
  ["removed", {}],
])("when the key can't be %s, the site isn't published", async (_, env) => {
  const { exitCode, commands, checked, log } = await play({
    env,
    answers: { [SITE_KEY_CHANGE]: failing },
  });

  expect(exitCode).toBe(1);
  expect(commands).toHaveLength(2);
  expect(checked).toEqual([]);
  expect(log).toContain("It broke");
  expect(log).toContain("Failed: updating the site's key");
  expect(log).toContain("The site online hasn't changed");
});

test("an unsafe or missing setting stops it before anything runs", async () => {
  const { exitCode, commands, checked, log } = await play({
    env: {
      GITHUB_ACTIONS: "true",
      PREVIEW_URL: "https://kids-events.example-account.workers.dev",
      CLOUDFLARE_API_TOKEN: "",
    },
  });

  expect(exitCode).toBe(1);
  expect(commands).toEqual([]);
  expect(checked).toEqual([]);
  expect(log).toContain("PREVIEW_URL must");
  expect(log).toContain("CLOUDFLARE_API_TOKEN isn't set");
  expect(log).toContain("Nothing online has changed");
  expect(log).not.toContain("example-account");
  for (const secret of SECRET_TEXTS) expect(log).not.toContain(secret);
});

test("a missing build stops it before anything runs", async () => {
  rmSync(join(root, BUILT_FILE));

  const { exitCode, commands, checked, log } = await play();

  expect(exitCode).toBe(1);
  expect(commands).toEqual([]);
  expect(checked).toEqual([]);
  expect(log).toContain("npm run build");
  expect(log).toContain("Nothing online has changed");
});

test("a failed database change stops it before the site", async () => {
  const { exitCode, commands, checked, log } = await play({
    answers: { [DATABASE_CHANGES]: failing },
  });

  expect(exitCode).toBe(1);
  expect(commands).toHaveLength(1);
  expect(checked).toEqual([]);
  expect(log).toContain("It broke");
  expect(log).toContain("Failed: applying the database changes");
  expect(log).toContain("The site online hasn't changed");
});

test.each([
  ["fails", failing],
  [
    "throws",
    () => {
      throw new Error("It broke");
    },
  ],
])("when publishing %s, nothing is checked or left behind", async (_, answer) => {
  const result = await play({ answers: { [PUBLISHING]: answer } });

  expect(result.exitCode).toBe(1);
  expect(result.checked).toEqual([]);
  expect(result.log).toContain("It broke");
  expect(result.log).toContain("Failed: publishing the site");
  // Wrangler can fail after the new version is already in use.
  expect(result.log).toContain("may already have changed");
  expectNothingLeft(result);
});

test.each([
  ["replaced", EMAIL_SETTINGS],
  ["removed", {}],
])("when publishing fails after the key was %s, the log says what that stops", async (_, env) => {
  const { log } = await play({ env, answers: { [PUBLISHING]: failing } });

  const line = log.split("\n").find((text) => text.startsWith("Failed:"));
  expect(line).toContain("SITE_KEY");
  expect(line).toContain(
    "the old site can't send emails or take decisions until a deployment works",
  );
});

test.each([
  ["secrets", /deployment-/, "wrangler.published.json"],
  ["configuration", /published/, "secrets.json"],
])(
  "when the %s can't be removed, it fails and the other is still removed",
  async (_, path, other) => {
    unremovable = path;

    const { exitCode, log, published } = await play({
      answers: {
        [PUBLISHING]: () => ({ exitCode: 0, output: "Uploaded" }),
      },
    });
    const left = [
      ...readdirSync(join(root, "build/server")),
      ...(existsSync(published.file) ? ["secrets.json"] : []),
    ];

    expect(exitCode).toBe(1);
    expect(log).toContain("Uploaded");
    expect(log).toContain("It's in use");
    expect(left).not.toContain(other);
  },
);

test("what the check finds is listed, and that the site has changed", async () => {
  const { exitCode, log } = await play({
    check: () => [
      "The home page: search engines may list it",
      "The health check: the site can't reach its database",
    ],
  });

  expect(exitCode).toBe(1);
  expect(log).toContain("- The home page: search engines may list it");
  expect(log).toContain(
    "- The health check: the site can't reach its database",
  );
  expect(log).toContain("The new version is already online");
});

test("a check that breaks also fails the deployment", async () => {
  const { exitCode, log } = await play({
    check: () => {
      throw new Error("It broke");
    },
  });

  expect(exitCode).toBe(1);
  expect(log).toContain("It broke");
  expect(log).toContain("The new version is already online");
});

const REVEALING = SECRET_TEXTS.map((text) => `before ${text} after`).join("\n");

test.each<[string, Played]>([
  [
    "printed by the tools",
    {
      answers: Object.fromEntries(
        [DATABASE_CHANGES, SITE_KEY_CHANGE, PUBLISHING].map((command) => [
          command,
          () => ({ exitCode: 0, output: REVEALING }),
        ]),
      ),
    },
  ],
  [
    "printed by a tool that fails",
    { answers: { [PUBLISHING]: () => ({ exitCode: 1, output: REVEALING }) } },
  ],
  [
    "in an error of a command",
    {
      answers: {
        [DATABASE_CHANGES]: () => {
          throw new Error(REVEALING);
        },
      },
    },
  ],
  [
    "in an error of the check",
    {
      check: () => {
        throw new Error(REVEALING);
      },
    },
  ],
  ["in what the check finds", { check: () => [REVEALING] }],
])("secrets %s don't reach the log", async (_, played) => {
  const { log } = await play({ env: EMAIL_SETTINGS, ...played });

  expect(log).toContain("before *** after");
  for (const secret of SECRET_TEXTS) expect(log).not.toContain(secret);
  // Nor what is left of the address when only a part is taken out of it.
  expect(log).not.toContain("***.");
  expect(log).not.toContain("example-account");
  expect(log).not.toContain("0123456789abcdef");
  expect(log).not.toContain("::add-mask::");
});

test("the account's part of the address is hidden on its own too", async () => {
  const { log } = await play({
    answers: {
      [PUBLISHING]: () => ({
        exitCode: 0,
        output: "Uses example-account.workers.dev",
      }),
    },
  });

  expect(log).toContain("Uses ***");
});

test("GitHub is asked first to hide the host and the name", async () => {
  const { printed } = await play({ env: { GITHUB_ACTIONS: "true" } });

  expect(printed.slice(0, 2)).toEqual([
    `::add-mask::${HOST}`,
    `::add-mask::${NAME}`,
  ]);
  const rest = printed.slice(2).join("\n");
  for (const secret of SECRET_TEXTS) expect(rest).not.toContain(secret);
});

test("a real command gets its arguments as they are and only its environment", async () => {
  const code =
    'console.log(process.argv[1], process.env.GIVEN, process.env.OURS); console.error("a warning"); process.exitCode = 3';
  // Windows itself adds a few, such as PATH.
  vi.stubEnv("OURS", "ours");
  const argument = `"a b" $HOME %PATH% & echo x; 'ж'`;

  const { exitCode, output } = await runCommand({
    args: ["-e", code, argument],
    env: { GIVEN: "given" },
    cwd: root,
  });

  expect(exitCode).toBe(3);
  expect(output).toContain(`${argument} given undefined`);
  expect(output).toContain("a warning");
});

test("a secret isn't torn apart by a warning in the middle of it", async () => {
  const code = `
    process.stdout.write("made-up-");
    setTimeout(() => process.stderr.write("a warning"), 50);
    setTimeout(() => process.stdout.write("token"), 100);`;

  const { output } = await runCommand({ args: ["-e", code], env: {}, cwd: root });

  expect(output).toContain("made-up-token");
  expect(output).toContain("a warning");
});

test("a command that is ended by a signal has failed", async () => {
  const { exitCode } = await runCommand({
    args: ["-e", 'process.kill(process.pid, "SIGKILL")'],
    env: {},
    cwd: root,
  });

  expect(exitCode).not.toBe(0);
});

test("a command that can't start is an error", async () => {
  await expect(
    runCommand({ args: ["-e", ""], env: {}, cwd: join(root, "missing") }),
  ).rejects.toThrow();
});

test("the script itself starts, and fails without settings", () => {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !(name in SETTINGS)),
  );

  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ["scripts/deploy.ts"],
    { env, encoding: "utf8" },
  );

  expect(status).toBe(1);
  expect(stderr).toBe("");
  for (const name of Object.keys(SETTINGS)) {
    expect(stdout).toContain(`${name} isn't set`);
  }
});

// Node.js 24.0 and 24.1 don't have `import.meta.main`.
test("the script also starts where import.meta.main is unknown", () => {
  const hook = `
    import { registerHooks } from "node:module";
    registerHooks({
      load(url, context, next) {
        const result = next(url, context);
        if (!url.endsWith("/scripts/deploy.ts")) return result;
        const source = String(result.source);
        return { ...result, source: source.replaceAll("import.meta.main", "undefined") };
      },
    });`;
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !(name in SETTINGS)),
  );

  const { status, stdout } = spawnSync(
    process.execPath,
    [
      "--import",
      `data:text/javascript,${encodeURIComponent(hook)}`,
      "scripts/deploy.ts",
    ],
    { env, encoding: "utf8" },
  );

  expect(status).toBe(1);
  expect(stdout).toContain("PREVIEW_URL isn't set");
});

// The workflows are read as text, because no YAML library is installed. These
// are a workflow's lines without comments and empty lines.
function workflow(file: string): string[] {
  return readFileSync(`.github/workflows/${file}`, "utf8")
    .split("\n")
    .filter((line) => !/^\s*(#|$)/.test(line));
}

/** The lines under `key:`, when the key is written at this indent. */
function under(lines: string[], key: string, indent = 0): string[] {
  const start = lines.indexOf(`${" ".repeat(indent)}${key}:`);
  if (start < 0) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.search(/\S/) <= indent);
  return end < 0 ? rest : rest.slice(0, end);
}

const keysAt = (lines: string[], indent: number) =>
  lines
    .filter((line) => line.search(/\S/) === indent)
    .map((line) => line.trim().replace(/:.*/, ""));

const job = (file: string, name: string) =>
  under(under(workflow(file), "jobs"), name, 2);

const ONLY_MAIN = "    if: github.ref == 'refs/heads/main'";
const INSTALL = [
  "      - uses: actions/checkout@v4",
  "      - uses: actions/setup-node@v4",
  "        with:",
  "          node-version: 24",
  "          cache: npm",
  "      - run: npm ci --no-audit --no-fund",
];
// The one step with secrets: all that the script reads.
const DEPLOY_STEP = [
  "      - run: node scripts/deploy.ts",
  "        env:",
  ...Object.keys({ ...SETTINGS, ...EMAIL_SETTINGS }).map(
    (name) => `          ${name}: \${{ secrets.${name} }}`,
  ),
  // Not a secret: GitHub would hide every "on" in the log.
  "          ORGANISER_ACCOUNTS: ${{ vars.ORGANISER_ACCOUNTS }}",
  "          SITE_LISTED: ${{ vars.SITE_LISTED }}",
];

// The one step of a collection with secrets, and only these two.
const COLLECT_STEP = [
  "      - run: node collector/collect.ts",
  "        env:",
  "          SUPABASE_PROJECT_REF: ${{ secrets.SUPABASE_PROJECT_REF }}",
  "          SUPABASE_COLLECTOR_KEY: ${{ secrets.SUPABASE_COLLECTOR_KEY }}",
  "          COLLECT_SOURCE: ${{ matrix.source }}",
  "          COLLECT_ACCEPT_FEWER: ${{ inputs.accept_fewer || false }}",
];

const DAILY_CHECKS_STEP = [
  "      - run: node scripts/daily-checks.ts",
  "        env:",
  "          SUPABASE_PROJECT_REF: ${{ secrets.SUPABASE_PROJECT_REF }}",
  "          SUPABASE_COLLECTOR_KEY: ${{ secrets.SUPABASE_COLLECTOR_KEY }}",
];

test("a deployment starts only on a push to main or by hand", () => {
  const lines = workflow("deploy.yml");

  expect(keysAt(lines, 0)).toEqual([
    "name",
    "on",
    "permissions",
    "concurrency",
    "jobs",
  ]);
  expect(under(lines, "on")).toEqual([
    "  push:",
    "    branches: [main]",
    "  workflow_dispatch:",
  ]);
  expect(under(lines, "permissions")).toEqual(["  contents: read"]);
});

test("a running deployment finishes before the next one starts", () => {
  expect(under(workflow("deploy.yml"), "concurrency")).toEqual([
    "  group: deploy-${{ github.ref }}",
    "  cancel-in-progress: false",
  ]);
});

test("nothing is deployed unless every check of main has passed", () => {
  expect(keysAt(under(workflow("deploy.yml"), "jobs"), 2)).toEqual([
    "verify",
    "checks",
    "deploy",
  ]);
  expect(job("deploy.yml", "verify")).toEqual([
    ONLY_MAIN,
    "    runs-on: ubuntu-latest",
    "    timeout-minutes: 15",
    "    steps:",
    ...INSTALL,
    "      - run: npm run verify",
  ]);
  expect(job("deploy.yml", "checks")).toEqual([
    ONLY_MAIN,
    "    uses: ./.github/workflows/project-checks.yml",
  ]);
  expect(job("deploy.yml", "deploy")).toEqual([
    ONLY_MAIN,
    "    needs: [verify, checks]",
    "    runs-on: ubuntu-latest",
    "    timeout-minutes: 15",
    "    steps:",
    ...INSTALL,
    "      - run: npm run build",
    ...DEPLOY_STEP,
  ]);
});

test("the checks that the deployment calls can't be skipped", () => {
  const lines = workflow("project-checks.yml");

  // `defaults`, for example, could replace the shell that runs every command.
  expect(keysAt(lines, 0)).toEqual(["name", "on", "permissions", "jobs"]);
  expect(under(lines, "on")).toEqual(["  pull_request:", "  workflow_call:"]);
  // A step or job that is allowed to fail counts as passed.
  expect(lines.join("\n")).not.toContain("continue-on-error");
  // The one condition is for keeping the traces of a failed run.
  const upload = lines.indexOf("      - uses: actions/upload-artifact@v4");
  expect(lines.filter((line) => /\bif["']?\s*:/.test(line))).toEqual([
    "        if: failure()",
  ]);
  expect(lines[upload + 1]).toBe("        if: failure()");
  expect(keysAt(under(lines, "jobs"), 2)).toEqual([
    "database",
    "browser",
    "built-site",
  ]);
  for (const [name, command, more] of [
    // Each of the two parts runs its half of the files: see below.
    ["database", "verify:db -- --shard=${{ matrix.part }}/2", ["strategy"]],
    ["browser", "verify:browser", []],
    ["built-site", "verify:built", []],
  ] as const) {
    const steps = job("project-checks.yml", name);
    expect(steps).toContain(`      - run: npm run ${command}`);
    // A skipped job counts as passed, so no `if`.
    expect(keysAt(steps, 4)).toEqual([
      ...more,
      "runs-on",
      "timeout-minutes",
      "steps",
    ]);
  }
  // Without the reservation, a download can hold the port that the database needs.
  // As many parts as the tests are split into, or some would never run.
  expect(job("project-checks.yml", "database")).toEqual([
    "    strategy:",
    "      fail-fast: false",
    "      matrix:",
    "        part: [1, 2]",
    "    runs-on: ubuntu-latest",
    "    timeout-minutes: 15",
    "    steps:",
    ...INSTALL,
    "      - run: sudo sysctl -w net.ipv4.ip_local_reserved_ports=54320-54329",
    "      - run: npm run db:start",
    "      - run: npm run verify:db -- --shard=${{ matrix.part }}/2",
  ]);
  expect(job("project-checks.yml", "built-site")).toEqual([
    "    runs-on: ubuntu-latest",
    "    timeout-minutes: 15",
    "    steps:",
    ...INSTALL,
    "      - run: npm run verify:built",
  ]);
});

test("a collection starts every day or by hand, with two inputs", () => {
  const lines = workflow("collect.yml");

  expect(keysAt(lines, 0)).toEqual([
    "name",
    "on",
    "permissions",
    "concurrency",
    "jobs",
  ]);
  // The owner's guides and the job's own messages use this name.
  expect(lines[0]).toBe("name: Collect events");
  const on = under(lines, "on");
  expect(keysAt(on, 2)).toEqual(["schedule", "workflow_dispatch"]);
  expect(under(on, "schedule", 2)).toEqual(['    - cron: "17 3 * * *"']);
  const inputs = under(under(on, "workflow_dispatch", 2), "inputs", 4);
  expect(keysAt(inputs, 6)).toEqual(["source", "accept_fewer"]);
  expect(under(inputs, "source", 6)).toEqual([
    "        description: Which source to collect",
    "        type: choice",
    "        options:",
    ...SOURCES.map(({ name }) => `          - ${name}`),
  ]);
  const acceptFewer = under(inputs, "accept_fewer", 6);
  expect(acceptFewer[0]).toMatch(/^ {8}description: "Accept fewer performances/);
  expect(acceptFewer.slice(1)).toEqual([
    "        type: boolean",
    "        default: false",
  ]);
});

test("a collection may only read the repository, and none is cancelled", () => {
  const lines = workflow("collect.yml");

  expect(under(lines, "permissions")).toEqual(["  contents: read"]);
  expect(under(lines, "concurrency")).toEqual([
    "  group: collect-${{ github.ref }}",
    "  cancel-in-progress: false",
  ]);
});

test("a collection runs only for main, with two secrets in its last step", () => {
  expect(keysAt(under(workflow("collect.yml"), "jobs"), 2)).toEqual([
    "collect",
  ]);
  expect(job("collect.yml", "collect")).toEqual([
    ONLY_MAIN,
    "    runs-on: ubuntu-latest",
    "    timeout-minutes: 25",
    // Every source of the code in a job of its own, or the one chosen by hand.
    // One that fails doesn't stop the others.
    "    strategy:",
    "      fail-fast: false",
    "      matrix:",
    "        source: ${{ fromJSON(inputs.source && format('[\"{0}\"]', inputs.source) || '" +
      JSON.stringify(SOURCES.map(({ name }) => name)) +
      "') }}",
    "    steps:",
    ...INSTALL,
    ...COLLECT_STEP,
  ]);
});

test("the daily checks start every day or by hand, only for main", () => {
  const lines = workflow("daily-checks.yml");

  expect(keysAt(lines, 0)).toEqual(["name", "on", "permissions", "jobs"]);
  // The owner's guide uses this name.
  expect(lines[0]).toBe("name: Daily checks");
  expect(under(lines, "on")).toEqual([
    "  schedule:",
    '    - cron: "43 7 * * *"',
    "  workflow_dispatch:",
  ]);
  expect(under(lines, "permissions")).toEqual(["  contents: read"]);
  expect(keysAt(under(lines, "jobs"), 2)).toEqual(["check"]);
  expect(job("daily-checks.yml", "check")).toEqual([
    ONLY_MAIN,
    "    runs-on: ubuntu-latest",
    "    timeout-minutes: 10",
    "    steps:",
    ...INSTALL,
    ...DAILY_CHECKS_STEP,
  ]);
});

test("only three steps get secrets, and only the deployment deploys", () => {
  const names = new RegExp(
    [
      ...Object.keys({ ...SETTINGS, ...EMAIL_SETTINGS }),
      "SUPABASE_COLLECTOR_KEY",
    ].join("|"),
    "i",
  );
  const files = readdirSync(".github/workflows");

  for (const file of files) {
    if (file === "deploy.yml") continue;
    let text = workflow(file).join("\n");
    const step = {
      "collect.yml": COLLECT_STEP,
      "daily-checks.yml": DAILY_CHECKS_STEP,
    }[file];
    if (step) {
      text = text.replace(step.join("\n"), "");
      expect(text, file).not.toMatch(/secrets/i);
    }

    expect(text, file).not.toMatch(names);
    expect(text, file).not.toMatch(
      /secrets\s*:\s*inherit|toJSON\(\s*secrets|secrets\s*\[/i,
    );
    expect(text, file).not.toMatch(
      /scripts\/deploy|wrangler\S* deploy|npm run deploy/,
    );
  }
  const rest = workflow("deploy.yml")
    .join("\n")
    .replace(DEPLOY_STEP.join("\n"), "");
  expect(rest).not.toMatch(/secrets/i);
  expect(rest).not.toMatch(names);
});
