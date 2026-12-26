import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";

// Tests that need the local Supabase database: `npm run verify:db`.
export default defineConfig({
  // For the tests that run the app's own code.
  resolve: {
    alias: {
      "cloudflare:workers": fileURLToPath(
        new URL("tests/db/cloudflare-workers.ts", import.meta.url),
      ),
    },
  },
  test: {
    include: ["tests/db/**/*.test.ts"],
    globalSetup: "tests/db/global-setup.ts",
    // The files share one database.
    fileParallelism: false,
    // Reading the job's key starts the Supabase CLI, which takes seconds.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
