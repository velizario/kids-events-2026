import { defineConfig } from "vitest/config";

// Tests of the built site, for `npm run verify:built`.
export default defineConfig({
  test: {
    include: ["tests/built/**/*.test.ts"],
  },
});
