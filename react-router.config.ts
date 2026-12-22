import type { Config } from "@react-router/dev/config";

export default {
  // Config options...
  // Server-side render by default, to enable SPA mode set this to `false`
  ssr: true,
  // The default asks the server about every link that appears, so again for each
  // 25 cards. There are few routes, so the browser can know them all at once.
  routeDiscovery: { mode: "initial" },
} satisfies Config;
