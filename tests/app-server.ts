import { createLogger, createServer } from "vite";

import {
  EMAIL_SETTING_NAMES,
  type EmailSettingName,
} from "../app/domain/email-settings";
import { safePort } from "./safe-port";
import { startStandInDatabase } from "./stand-in-database";

type StandInDatabase = Awaited<ReturnType<typeof startStandInDatabase>>;

/**
 * Starts the real app against a stand-in database, and keeps what the app
 * logs. `reset` forgets the log and the database calls, and removes the events,
 * also those that were sent. Another `databaseUrl` is for an app whose settings
 * are wrong; an empty one would be filled in from `.env`. The app sends emails
 * only with `emailSettings`, and has accounts only with `hasAccounts`. A
 * `database` that a test brings is left running.
 */
export async function startApp({
  databaseUrl = "",
  emailSettings = {},
  hasAccounts = false,
  isListed = false,
  database: given,
}: {
  databaseUrl?: string;
  emailSettings?: Partial<Record<EmailSettingName, string>>;
  hasAccounts?: boolean;
  isListed?: boolean;
  database?: StandInDatabase;
} = {}) {
  if (Object.keys(emailSettings).length > 0 && !emailSettings.EMAIL_API_URL) {
    throw new Error("Name a stand-in: the app would send to the real service.");
  }
  const database = given ?? (await startStandInDatabase());
  process.env.CLOUDFLARE_INCLUDE_PROCESS_ENV = "true";
  process.env.SUPABASE_URL = databaseUrl || database.url;
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-key";
  for (const name of EMAIL_SETTING_NAMES) {
    // Blank counts as not set, and keeps out what is in `.env`.
    process.env[name] = emailSettings[name] || " ";
  }
  process.env.ORGANISER_ACCOUNTS = hasAccounts ? "on" : " ";
  process.env.SITE_LISTED = isListed ? "on" : " ";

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
      database.reviews.length = 0;
      database.emails.length = 0;
      database.alerts.length = 0;
      database.reports.length = 0;
      database.answerReportsWith(null);
      database.answerChangesWith(null);
      database.counted.length = 0;
      database.failFunction(null);
      database.accounts.reset();
      database.admin.reset();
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
      if (!given) await database.stop();
    },
  };
}
