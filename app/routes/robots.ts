import { requireListed } from "../lib/listed-setting.server";
import type { Route } from "./+types/robots";

/**
 * Forbids nothing: a search engine that may not read a page doesn't learn that
 * it must not be listed either.
 */
export function loader({ request }: Route.LoaderArgs) {
  requireListed();
  const sitemap = new URL("/sitemap.xml", request.url);
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${sitemap}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
