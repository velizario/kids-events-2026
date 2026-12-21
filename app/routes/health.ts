import { createSupabaseClient } from "../lib/supabase.server";

/** Reports whether the site is up and can reach its database. */
export async function loader() {
  const { data, error } = await createSupabaseClient().rpc("health_check");
  const databaseOk = !error && data === true;

  return Response.json(
    { site: "ok", database: databaseOk ? "ok" : "unavailable" },
    {
      status: databaseOk ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
