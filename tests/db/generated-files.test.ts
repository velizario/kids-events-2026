import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

import { generatedFiles, locate } from "../../scripts/generated-files";

// The pipeline's database job runs this too, so an outdated file isn't merged.
it.each(Object.values(generatedFiles))(
  "$path matches the database",
  ({ path, command, generate }) => {
    const file = locate(path);
    const committed = existsSync(file) ? readFileSync(file, "utf8") : "";
    const generated = generate();

    // Not `toBe` on the texts: a failure would print thousands of lines.
    expect(
      generated === committed,
      `${path} doesn't match the local database. Run "${command}" and commit the file. ` +
        `A local database with another migration or an earlier draft of one also ` +
        `causes this, or hides it until the pipeline runs: "npm run db:reset" ` +
        `repairs that, but deletes local data.\n` +
        firstDifference(committed, generated),
    ).toBe(true);
  },
);

/** The first line in which the two texts differ, as each of them has it. */
function firstDifference(committed: string, generated: string) {
  const file = committed.split("\n");
  const database = generated.split("\n");
  const found = database.findIndex((line, index) => line !== file[index]);
  // Without one, the file only has more lines.
  const index = found === -1 ? database.length : found;
  const quoted = (line: string | undefined) =>
    line === undefined ? "no such line" : JSON.stringify(line);
  return `Line ${index + 1} in the file: ${quoted(file[index])}
Line ${index + 1} from the database: ${quoted(database[index])}`;
}
