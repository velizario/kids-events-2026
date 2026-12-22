import { createSupabaseClient } from "../lib/supabase.server";
import type { Route } from "./+types/health";

const DATABASE_TIMEOUT_MS = 3_000;

/** Reports whether the site is up and can reach its database. */
export async function loader({ request }: Route.LoaderArgs) {
  const { data, error } = await createSupabaseClient()
    .rpc("health_check")
    .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
  const databaseOk = !error && data === true;

  if (!databaseOk) {
    console.error(
      JSON.stringify({
        event: "health_check_failed",
        // Cloudflare sets cf-ray on every request it passes on.
        requestId: request.headers.get("cf-ray") ?? crypto.randomUUID(),
        code: error?.code,
        reason: error?.message ?? "unexpected answer",
      }),
    );
  }

  return Response.json(
    { site: "ok", database: databaseOk ? "ok" : "unavailable" },
    {
      status: databaseOk ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
