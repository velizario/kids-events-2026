import { reactRouter } from "@react-router/dev/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

import { EMAIL_SETTING_NAMES } from "./app/domain/email-settings";
import { localInbox } from "./scripts/local-inbox";

// Only settings that are named reach the Worker from .env. These are named here
// and not as required in wrangler.jsonc, because the site works without them.
const notSet = Object.fromEntries(
  [...EMAIL_SETTING_NAMES, "ORGANISER_ACCOUNTS", "SITE_LISTED"].map((name) => [name, ""]),
);

export default defineConfig(({ command }) => ({
  plugins: [
    localInbox(),
    cloudflare({
      viteEnvironment: { name: "ssr" },
      // Copies that run side by side would clash on the debugger's port.
      inspectorPort: process.env.RUNS_IN_COPY ? false : undefined,
      // Not in a build, which would publish them as empty.
      config: command === "serve" ? { vars: notSet } : {},
    }),
    tailwindcss(),
    reactRouter(),
  ],
  build: {
    // Every answer with a list would repeat drawings that are written into it.
    assetsInlineLimit: (file) =>
      file.replaceAll("\\", "/").includes("/app/drawings/") ? false : undefined,
  },
  resolve: {
    tsconfigPaths: true,
  },
}));
