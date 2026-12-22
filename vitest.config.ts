import { configDefaults, defineConfig } from "vitest/config";

// Separate from vite.config.ts, because the tests start the app themselves.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // These need the local database (`npm run verify:db`) or a build
    // (`npm run verify:built`).
    exclude: [...configDefaults.exclude, "tests/db/**", "tests/built/**"],
    // Two copies of the app clash on Cloudflare's local port and state files.
    fileParallelism: false,
  },
});
