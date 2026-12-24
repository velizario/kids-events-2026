import { spawnSync } from "node:child_process";
import type { RequestListener } from "node:http";
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, expect, test } from "vitest";

import { type Check, runDailyChecks } from "../scripts/daily-checks";
import { startStandInDatabase } from "./stand-in-database";

// All made up.
const SETTINGS = {
  SUPABASE_PROJECT_REF: "madeupprojectref1234",
  SUPABASE_COLLECTOR_KEY: "sb_secret_made-up_key",
};

let database: Awaited<ReturnType<typeof startStandInDatabase>>;
// A new one each time: an open connection of the test before could be used again
// and break in another way than one to a database that isn't there.
beforeEach(async () => {
  database = await startStandInDatabase();
});
afterEach(() => database.stop());

const answer =
  (status: number, body: unknown): RequestListener =>
  (_, response) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(typeof body === "string" ? body : JSON.stringify(body));
  };

/** Answers each check with its own rows. */
const found =
  (waiting: unknown, quiet: unknown): RequestListener =>
  (request, response) =>
    answer(200, request.url!.includes("/quiet_sources") ? quiet : waiting)(
      request,
      response,
    );

const waiting = (
  emails: number,
  events: number,
  hasSiteKey: boolean,
  quiet: unknown = [],
) =>
  found(
    [
      {
        emails_waiting: emails,
        events_waiting: events,
        has_site_key: hasSiteKey,
      },
    ],
    quiet,
  );

/** Runs the checks and collects what they print. */
async function run({
  env = {},
  checks,
  timeoutMs,
}: {
  env?: Record<string, string>;
  checks?: Check[];
  timeoutMs?: number;
} = {}) {
  const opened: unknown[] = [];
  const lines: string[] = [];
  const exitCode = await runDailyChecks({
    env: { ...SETTINGS, ...env },
    openDatabase: (access) => {
      opened.push(access);
      return createClient(database.url, access.key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    },
    print: (line) => lines.push(line),
    checks,
    timeoutMs,
  });
  return {
    exitCode,
    opened,
    output: lines.join("\n"),
    log: lines.map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}

test("passes when nothing waits for too long", async () => {
  database.answerWith(waiting(0, 0, true));

  const { exitCode, log, opened } = await run();

  expect(exitCode).toBe(0);
  expect(database.calls).toMatchObject([
    { path: "/rest/v1/rpc/waiting_too_long" },
    { path: "/rest/v1/rpc/quiet_sources" },
  ]);
  expect(opened).toEqual([
    {
      projectRef: SETTINGS.SUPABASE_PROJECT_REF,
      key: SETTINGS.SUPABASE_COLLECTOR_KEY,
    },
  ]);
  expect(log.map(({ message }) => message)).toEqual([
    "Passed: emails about sent events",
    "Passed: sources that are quiet",
  ]);
});

test("fails when emails are stuck, and says how many and what to do", async () => {
  database.answerWith(waiting(3, 0, true));

  const { exitCode, log } = await run();

  expect(exitCode).toBe(1);
  expect(log).toHaveLength(2);
  expect(log[0]).toMatchObject({
    message: "Failed: emails about sent events",
    problems: [
      expect.stringMatching(
        /^Emails waiting for more than 6 hours: 3\. .*docs\/deployment\.md/,
      ),
    ],
  });
});

test("undecided events alone are fine on a site with email settings", async () => {
  database.answerWith(waiting(0, 2, true));

  expect((await run()).exitCode).toBe(0);
});

test("undecided events fail on a site without email settings", async () => {
  database.answerWith(waiting(0, 2, false));

  const { exitCode, log } = await run();

  expect(exitCode).toBe(1);
  expect(log[0].problems).toEqual([
    expect.stringMatching(
      /^Sent events waiting for your decision for more than 6 hours: 2\. The site has no email settings\. .*docs\/deployment\.md/,
    ),
  ]);
});

test("with settings, stuck emails count also beside undecided events", async () => {
  // As with a wrong key for Resend from the start.
  database.answerWith(waiting(4, 2, true));

  const { exitCode, log } = await run();

  expect(exitCode).toBe(1);
  expect(log[0].problems).toEqual([
    expect.stringMatching(/^Emails waiting for more than 6 hours: 4\./),
  ]);
});

test("without settings only the events count, not the emails it can't send", async () => {
  database.answerWith(waiting(4, 2, false));

  const { exitCode, log } = await run();

  expect(exitCode).toBe(1);
  expect(log[0].problems).toEqual([
    expect.stringMatching(/^Sent events waiting for your decision/),
  ]);
});

test("a site without email settings passes once every event is decided", async () => {
  // Each decision plans an email to the sender, which nobody expects here.
  database.answerWith(waiting(4, 0, false));

  expect((await run()).exitCode).toBe(0);
});

test("fails when the database can't be reached", async () => {
  const { exitCode, log } = await database.whileUnreachable(() => run());

  expect(exitCode).toBe(1);
  expect(log).toMatchObject(
    ["emails about sent events", "sources that are quiet"].map((name) => ({
      message: `Failed: ${name}`,
      error: expect.stringMatching(/fetch failed.*ECONNREFUSED/),
    })),
  );
});

test("fails when the database doesn't answer in time", async () => {
  database.answerWith(() => {});

  const { exitCode, log } = await run({ timeoutMs: 200 });

  expect(exitCode).toBe(1);
  expect(log.at(-1)!.error).toContain("timeout");
});

test.each<[string, number, unknown, RegExp]>([
  [
    "a refusal",
    403,
    { code: "42501", message: "permission denied", details: null, hint: null },
    /^permission denied \(42501\)$/,
  ],
  ["an answer of something else", 502, "<html>Bad</html>", /^HTTP 502: <html>/],
  ["no row", 200, [], /^HTTP 200: no numbers/],
  ["an empty answer", 200, "", /^HTTP 200: no numbers/],
  [
    "a row without numbers",
    200,
    [{ emails_waiting: null, events_waiting: 0, has_site_key: true }],
    /^HTTP 200: no numbers/,
  ],
])("fails with %s", async (_, status, body, expected) => {
  database.answerWith(answer(status, body));

  const { exitCode, log } = await run();

  expect(exitCode).toBe(1);
  expect(log[0].error).toMatch(expected);
});

test("Daily check: fails for each quiet source, and says since when", async () => {
  database.answerWith(
    waiting(0, 0, true, [
      { source: "test-one", last_success_at: "2026-12-19T03:17:00+00:00" },
      { source: "test-two", last_success_at: "2026-12-20T03:17:00.5+00:00" },
      { source: "test-three", last_success_at: null },
    ]),
  );

  const { exitCode, log } = await run();

  expect(exitCode).toBe(1);
  expect(log).toMatchObject([
    { message: "Passed: emails about sent events" },
    {
      message: "Failed: sources that are quiet",
      problems: [
        expect.stringMatching(
          /^test-one was last collected at 2026-12-19T03:17Z\. .*"A source is quiet" in docs\/deployment\.md/,
        ),
        expect.stringMatching(/^test-two was last collected at 2026-12-20T03:17Z\./),
        expect.stringMatching(/^test-three is switched on but was never collected\./),
      ],
    },
  ]);
});

test.each<[string, unknown]>([
  ["no list", ""],
  ["a source without a time", [{ source: "test-one" }]],
  ["a time that isn't one", [{ source: "test-one", last_success_at: "x" }]],
])("the check of the sources fails with %s", async (_, quiet) => {
  database.answerWith(waiting(0, 0, true, quiet));

  const { exitCode, log } = await run();

  expect(exitCode).toBe(1);
  expect(log[1].error).toMatch(/^HTTP 200: no list of quiet sources/);
});

test("every check runs, also after one that fails or breaks", async () => {
  const { exitCode, log } = await run({
    checks: [
      { name: "first", find: async () => ["Do this."] },
      {
        name: "second",
        find: () => Promise.reject(new Error("It broke")),
      },
      { name: "third", find: async () => [] },
    ],
  });

  expect(exitCode).toBe(1);
  expect(log).toMatchObject([
    { message: "Failed: first", problems: ["Do this."] },
    { message: "Failed: second", error: "It broke" },
    { message: "Passed: third" },
  ]);
  // One ID for the whole run.
  expect(log[0].run).toMatch(/^[0-9a-f-]{36}$/);
  expect(new Set(log.map((line) => line.run)).size).toBe(1);
});

test("neither the key nor the project's ID is in the output", async () => {
  const { SUPABASE_PROJECT_REF: ref, SUPABASE_COLLECTOR_KEY: key } = SETTINGS;
  // Every place where a long answer could be cut is inside the ID.
  database.answerWith(answer(502, `${key} ${ref.repeat(100)}`));

  const { output } = await run();

  expect(output).toContain("HTTP 502: *** ***");
  expect(output).not.toContain("made-up");
  expect(output).not.toContain(ref.slice(0, 5));
  expect(output.length).toBeLessThan(1_000);
});

test("wrong or missing settings stop it before any request", async () => {
  const { exitCode, opened, log, output } = await run({
    env: {
      SUPABASE_PROJECT_REF: "https://made-up.example.test",
      SUPABASE_COLLECTOR_KEY: "",
    },
  });

  expect(exitCode).toBe(1);
  expect(opened).toEqual([]);
  expect(log).toMatchObject([
    {
      message: "Failed: checking the settings.",
      problems: [
        expect.stringMatching(/^SUPABASE_PROJECT_REF must/),
        "SUPABASE_COLLECTOR_KEY isn't set",
      ],
    },
  ]);
  expect(output).not.toContain("made-up");
});

test("the script itself starts, and fails without settings", () => {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !(name in SETTINGS)),
  );

  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ["scripts/daily-checks.ts"],
    { env, encoding: "utf8" },
  );

  expect(status).toBe(1);
  expect(stderr).toBe("");
  for (const name of Object.keys(SETTINGS)) {
    expect(stdout).toContain(`${name} isn't set`);
  }
});
