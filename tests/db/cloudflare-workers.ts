// What the app imports from "cloudflare:workers", which Node.js doesn't have:
// vitest.db.config.ts and tsconfig.node.json give it this file instead.
// Everything it names is on this machine, so no email can reach anybody.
import { SITE_KEY } from "../stand-in-email-service";
import { databaseUrl, publishableKey } from "./database";

export const env = {
  SUPABASE_URL: databaseUrl,
  SUPABASE_PUBLISHABLE_KEY: publishableKey,
  SITE_KEY,
  SITE_URL: "http://localhost:5173",
  RESEND_API_KEY: "re_made_up",
  EMAIL_FROM: "events@example.test",
  ADMIN_EMAIL: "admin@example.test",
  // A test that sends emails puts its stand-in's address here.
  EMAIL_API_URL: "http://127.0.0.1:9/emails",
  ORGANISER_ACCOUNTS: "on",
};

/** The tests call what sends emails after an answer by itself. */
export const waitUntil: (work: Promise<unknown>) => void = () => {};
