import { logFailure } from "../lib/log.server";
import { createSupabaseClient, DATABASE_TIMEOUT_MS } from "../lib/supabase.server";
import type { Route } from "./+types/health";

/** Reports whether the site is up and can reach its database. */
export async function loader({ request }: Route.LoaderArgs) {
  const { data, error } = await createSupabaseClient()
    .rpc("health_check")
    .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
  const databaseOk = !error && data === true;

  if (!databaseOk) {
    logFailure(request, {
      event: "health_check_failed",
      code: error?.code,
      reason: error?.message ?? "unexpected answer",
    });
  }

  return Response.json(
    { site: "ok", database: databaseOk ? "ok" : "unavailable" },
    {
      status: databaseOk ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
