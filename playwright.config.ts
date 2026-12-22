import { defineConfig } from "@playwright/test";

// Browser tests: `npm run verify:browser`. They start the app themselves.
export default defineConfig({
  testDir: "tests/browser",
  forbidOnly: true,
  // Two copies of the app clash on Cloudflare's local port and state files.
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    browserName: "chromium",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    trace: "retain-on-failure",
  },
});
