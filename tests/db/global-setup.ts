import { databaseUrl, visitorClient } from "./database";

// Fails the whole run with one clear message. Database tests never skip.
export default async function setup() {
  const { error } = await visitorClient()
    .rpc("health_check")
    .abortSignal(AbortSignal.timeout(10_000));

  if (error) {
    throw new Error(
      `Can't reach the local database at ${databaseUrl}. ` +
        `Start it with "npm run db:start" (needs Docker). Cause: ${error.message}`,
    );
  }
}
