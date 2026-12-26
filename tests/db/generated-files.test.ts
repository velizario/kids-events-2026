import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

import { generatedFiles, locate } from "../../scripts/generated-files";

// The pipeline's database job runs this too, so an outdated file isn't merged.
it.each(Object.values(generatedFiles))(
  "$path matches the database",
  ({ path, command, generate }) => {
    const file = locate(path);
    const committed = existsSync(file) ? readFileSync(file, "utf8") : "";

    // Not `toBe` on the texts: a failure would print thousands of lines.
    expect(
      generate() === committed,
      `${path} doesn't match the local database. Run "${command}" and commit the file. ` +
        `A local database with other migrations, for example from another branch, ` +
        `also causes this: "npm run db:reset" repairs that.`,
    ).toBe(true);
  },
);
