import { LISTED_PAGES } from "../domain/listing";
import { requireListed } from "../lib/listed-setting.server";
import { logFailure } from "../lib/log.server";
import { callDatabase } from "../lib/supabase.server";
import type { Route } from "./+types/sitemap";

/** The addresses of all public pages and upcoming events, for search engines. */
export async function loader({ request }: Route.LoaderArgs) {
  requireListed();
  const { data, failure } = await callDatabase((client) =>
    client.rpc("upcoming_event_ids", { as_of: new Date().toISOString() }),
  );
  if (failure || !Array.isArray(data)) {
    logFailure(request, {
      event: "sitemap_failed",
      code: failure?.code,
      reason: "unexpected answer",
    });
    return new Response(null, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const paths = [...LISTED_PAGES, ...data.map((id) => `/events/${id}`)];
  // None of these has a sign that XML would need to escape.
  const urls = paths.map(
    (path) => `<url><loc>${new URL(path, request.url)}</loc></url>`,
  );
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`,
    {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    },
  );
}
