import { createLogger, createServer } from "vite";

import { safePort } from "./safe-port";
import { startStandInDatabase } from "./stand-in-database";

/**
 * Starts the real app against a stand-in database, and keeps what the app
 * logs. `reset` forgets the log and the database calls, and removes the events,
 * also those that were sent. Another `databaseUrl` is for an app whose settings
 * are wrong; an empty one would be filled in from `.env`.
 */
export async function startApp({ databaseUrl = "" } = {}) {
  const database = await startStandInDatabase();
  process.env.CLOUDFLARE_INCLUDE_PROCESS_ENV = "true";
  process.env.SUPABASE_URL = databaseUrl || database.url;
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-key";

  const logged: string[] = [];
  const logger = createLogger("info");
  logger.info = logger.warn = logger.error = (message) => {
    logged.push(message);
  };

  const server = await createServer({
    server: { host: "127.0.0.1", port: await safePort() },
    customLogger: logger,
  });
  await server.listen();

  return {
    database,
    siteUrl: server.resolvedUrls!.local[0],
    logged,
    reset() {
      logged.length = 0;
      database.calls.length = 0;
      database.submissions.length = 0;
      database.answerWithRows([]);
      database.answerWithEvents([]);
    },
    /** While this is true, Vite may still reload open pages. */
    preparesDependencies: () =>
      Object.values(server.environments).some(
        ({ depsOptimizer }) =>
          depsOptimizer &&
          Object.keys(depsOptimizer.metadata.discovered).length > 0,
      ),
    async stop() {
      await server.close();
      await database.stop();
    },
  };
}
