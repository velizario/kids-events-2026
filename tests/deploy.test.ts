import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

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

function problemsWith(changed: Record<string, string | undefined>) {
  const result = readSettings({ ...SETTINGS, ...changed });
  return "problems" in result ? result.problems : [];
}

test("the Worker's name and host come from the address", () => {
  expect(readSettings(SETTINGS)).toEqual({
    settings: { ...SETTINGS, host: HOST, name: NAME },
  });
});

test.each([
  ["one slash at the end", `https://${HOST}/`],
  ["exactly 16 random characters", "https://a-0123456789abcdef.b.workers.dev"],
  ["a name of 63 characters", `https://${"a".repeat(63)}.b.workers.dev`],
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
  ["with a name of 64 characters", `https://${"a".repeat(64)}.b.workers.dev`],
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

  expect(publishedConfiguration(built, NAME)).toEqual({
    ...built,
    name: NAME,
    workers_dev: true,
  });
});

test("versions get no address of their own, whatever was built", () => {
  const published = publishedConfiguration({ preview_urls: true }, NAME);

  expect(published.preview_urls).toBe(false);
});

test("running Wrangler by hand gives no public address", () => {
  const configuration = readFileSync("wrangler.jsonc", "utf8");

  expect(configuration).toMatch(/^ {2}"workers_dev": false,$/m);
  expect(configuration).toMatch(/^ {2}"preview_urls": false,$/m);
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
  expect(Object.values(scripts).join()).not.toContain("wrangler deploy");
});
