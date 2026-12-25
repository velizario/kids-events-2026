import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";

// Runs a whole suite in several copies of the working tree side by side:
// `npm run parallel -- test` or `npm run parallel -- browser`. In one folder
// two copies of the app clash on Cloudflare's state files, so the suites run
// one file at a time there. COPIES sets another number of copies.
const SUITES: Record<string, string[]> = {
  test: ["node_modules/vitest/vitest.mjs", "run"],
  browser: ["node_modules/@playwright/test/cli.js", "test", "--reporter=list"],
};

const repository = resolve(import.meta.dirname, "..");
const [suite, ...others] = process.argv.slice(2);
if (!Object.hasOwn(SUITES, suite ?? "") || others.length > 0) {
  console.error("Usage: npm run parallel -- test|browser");
  process.exit(2);
}
const copies = Number(
  process.env.COPIES ??
    Math.min(6, Math.max(2, Math.floor(availableParallelism() / 2))),
);
if (!Number.isInteger(copies) || copies < 1) {
  console.error("COPIES must be a whole number from 1");
  process.exit(2);
}

// The copies stay for the next run, which then needs no installation.
const root = join(
  tmpdir(),
  `kids-events-copies-${createHash("sha256").update(repository).digest("hex").slice(0, 8)}`,
);
mkdirSync(root, { recursive: true });
lock(join(root, "running"));

// What git knows or would add. So `.env`, which git ignores, is never copied.
const files = execFileSync(
  "git",
  ["ls-files", "-co", "--exclude-standard", "-z"],
  { cwd: repository, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
)
  .split("\0")
  .filter((file) => file && existsSync(join(repository, file)));

const started = Date.now();
const passed = await Promise.all(
  Array.from({ length: copies }, (_, index) =>
    // One that breaks, such as on a locked file, doesn't leave the others alone.
    runPart(index + 1).catch((error: unknown) => {
      console.error(`Part ${index + 1}: FAILED. ${String(error)}`);
      return false;
    }),
  ),
);
const seconds = Math.round((Date.now() - started) / 1000);
console.log(
  passed.every(Boolean)
    ? `All ${copies} parts passed in ${seconds} s.`
    : `Failed after ${seconds} s. Logs and copies: ${root}`,
);
process.exit(passed.every(Boolean) ? 0 : 1);

/** Two runs at once would delete each other's files. */
function lock(file: string) {
  const owner = existsSync(file) ? Number(readFileSync(file, "utf8")) : 0;
  if (owner && isRunning(owner)) {
    console.error(`Another run is still going on (process ${owner}).`);
    process.exit(2);
  }
  writeFileSync(file, String(process.pid));
  process.on("exit", () => rmSync(file, { force: true }));
}

function isRunning(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function runPart(part: number) {
  const folder = join(root, `copy${part}`);
  const log = join(root, `${suite}${part}.log`);
  mkdirSync(folder, { recursive: true });
  for (const name of readdirSync(folder)) {
    if (name === "node_modules") continue;
    rmSync(join(folder, name), { recursive: true, maxRetries: 5 });
  }
  for (const file of files) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    cpSync(join(repository, file), join(folder, file));
  }

  const lockfile = readFileSync(join(folder, "package-lock.json"), "utf8");
  const installed = join(folder, "node_modules", ".installed-lockfile");
  if (!existsSync(installed) || readFileSync(installed, "utf8") !== lockfile) {
    console.log(`Part ${part}: installing packages`);
    // npm is a script on Windows, which only a shell can start.
    const npm = "npm ci --no-audit --no-fund --prefer-offline";
    if ((await run(npm, [], folder, log, true)) !== 0) return report(part, log);
    writeFileSync(installed, lockfile);
  }

  const args = [...SUITES[suite], `--shard=${part}/${copies}`];
  const code = await run(process.execPath, args, folder, log, false);
  return report(part, log, code === 0);
}

function run(
  command: string,
  args: string[],
  cwd: string,
  log: string,
  shell: boolean,
) {
  return new Promise<number>((done) => {
    const output = createWriteStream(log);
    const child = spawn(command, args, {
      cwd,
      shell,
      // Read in vite.config.ts.
      env: { ...process.env, RUNS_IN_COPY: "true" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.pipe(output, { end: false });
    child.stderr.pipe(output, { end: false });
    child.on("error", (error) => output.write(String(error)));
    child.on("close", (code) => output.end(() => done(code ?? 1)));
  });
}

/** Prints the numbers of a part that passed, and everything of one that didn't. */
function report(part: number, log: string, isGood = false) {
  const text = stripVTControlCharacters(readFileSync(log, "utf8"));
  const numbers = text
    .split("\n")
    .filter((line) => /^\s*(Tests\s|\d+ (passed|failed|flaky|skipped))/.test(line))
    .map((line) => line.trim().replace(/\s+/g, " "));
  console.log(isGood ? "" : text);
  console.log(`Part ${part}: ${isGood ? "passed" : "FAILED"}. ${numbers.join(", ") || "No tests in it"}`);
  return isGood;
}
