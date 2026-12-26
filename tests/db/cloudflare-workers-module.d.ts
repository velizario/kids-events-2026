// For `tsc` only. Not `paths` in tsconfig: Vite reads them, and would build the stub into the site.
declare module "cloudflare:workers" {
  export const env: typeof import("./cloudflare-workers").env;
  export const waitUntil: typeof import("./cloudflare-workers").waitUntil;
}
