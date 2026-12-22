// Writes the database's types, for `npm run db:types`. A shell redirect would
// empty the file before knowing whether generating works.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";

const cli = fileURLToPath(
  new URL("../node_modules/supabase/dist/supabase.js", import.meta.url),
);
const target = new URL("../app/lib/database.types.ts", import.meta.url);

// Throws if the command fails, and its error output is shown as it comes.
const types = execFileSync(
  process.execPath,
  [cli, "gen", "types", "typescript", "--schema", "public", "--agent=no"],
  { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
);

if (!types.includes("export type Database")) {
  throw new Error("The output isn't a set of types. Nothing was written.");
}
writeFileSync(target, types);
