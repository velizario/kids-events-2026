import { defineConfig } from "vitest/config";

// Separate from vite.config.ts, because the tests start the app themselves.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Two copies of the app clash on Cloudflare's local port and state files.
    fileParallelism: false,
  },
});
