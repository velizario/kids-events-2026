import { defineConfig } from "vitest/config";

// Tests that need the local Supabase database: `npm run verify:db`.
export default defineConfig({
  test: {
    include: ["tests/db/**/*.test.ts"],
    globalSetup: "tests/db/global-setup.ts",
    // The files share one database.
    fileParallelism: false,
    // Each administrator query starts the Supabase CLI, which takes seconds.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
