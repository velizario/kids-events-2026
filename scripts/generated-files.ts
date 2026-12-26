// The files that are generated from the local database, for `npm run db:types`
// and `npm run db:schema`. A test compares them with the database. A shell
// redirect would empty a file before knowing whether generating works.
import { execFileSync } from "node:child_process";
import { realpathSync, writeFileSync } from "node:fs";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";

const SCHEMA_HEADER = `-- Made by \`npm run db:schema\` from the local database. Never edit it by hand:
-- the migrations in supabase/migrations/ are the source. To change a function,
-- copy its current version from here, not from an old migration.
-- Not in here: the daily jobs and the trigger on auth.users.
`;

export function locate(path: string) {
  return new URL(`../${path}`, import.meta.url);
}

/** Runs the command-line tool, which asks the local database. */
function supabase(...args: string[]) {
  const cli = fileURLToPath(locate("node_modules/supabase/dist/supabase.js"));
  // Throws if the command fails, and its error output is shown as it comes.
  return execFileSync(
    process.execPath,
    [cli, ...args, "--schema", "public", "--agent=no"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
}

function generateTypes() {
  const types = supabase("gen", "types", "typescript");
  if (!types.includes("export type Database")) {
    throw new Error("The output isn't a set of types. Nothing was written.");
  }
  return types;
}

function generateSchema() {
  const schema = supabase("db", "dump").replaceAll("\r\n", "\n").trim();
  if (
    !schema.includes("CREATE TABLE") ||
    !schema.includes("CREATE OR REPLACE FUNCTION")
  ) {
    throw new Error("The output isn't the schema. Nothing was written.");
  }
  return `${SCHEMA_HEADER}\n${schema}\n`;
}

export const generatedFiles = {
  types: {
    path: "app/lib/database.types.ts",
    command: "npm run db:types",
    generate: generateTypes,
  },
  schema: {
    path: "supabase/schema.sql",
    command: "npm run db:schema",
    generate: generateSchema,
  },
};

// Not `import.meta.main`: see scripts/daily-checks.ts.
const started = process.argv[1];
if (started && realpathSync(started) === fileURLToPath(import.meta.url)) {
  const name = process.argv[2];
  if (name !== "types" && name !== "schema") {
    throw new Error('Say which file to write: "types" or "schema".');
  }
  const { path, generate } = generatedFiles[name];
  writeFileSync(locate(path), generate());
}
