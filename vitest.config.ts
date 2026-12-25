import { configDefaults, defineConfig } from "vitest/config";

// Separate from vite.config.ts, because the tests start the app themselves.
export default defineConfig({
  // Drawings keep the names of their files, as in vite.config.ts.
  build: { assetsInlineLimit: 0 },
  test: {
    include: ["tests/**/*.test.ts"],
    // These need the local database (`npm run verify:db`) or a build
    // (`npm run verify:built`).
    exclude: [...configDefaults.exclude, "tests/db/**", "tests/built/**"],
    // Two copies of the app clash on Cloudflare's local port and state files.
    // `npm run parallel -- test` runs them side by side in folders of their own.
    fileParallelism: false,
  },
});
