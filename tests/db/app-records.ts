// A complete event for the tests that read the database's answers through the
// app's own code, and what the app should make of it. Everything is made up.
import { createHash, randomUUID } from "node:crypto";

import { env } from "./cloudflare-workers";
import { runSql, selectSql } from "./database";

export const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");

const FIRST = {
  startsAt: "2097-03-10T09:00:00Z",
  endsAt: "2097-03-10T10:00:00Z",
};
const SECOND = { startsAt: "2097-03-11T09:00:00Z", endsAt: null };

/** All that the app knows about an event that `addEvent` added. */
export const expectedDetails = (eventId: string, title: string) => ({
  eventId,
  title,
  category: "theatre" as const,
  area: "Център",
  ageMin: 3,
  ageMax: 7,
  priceMin: 7.5,
  priceMax: 12,
  performances: [FIRST, SECOND],
  description: "Измислено описание",
  venue: "Измислена зала",
  address: "ул. Примерна 1",
  organiser: "Измислен клуб",
  organiserUrl: "https://organiser.example.test/",
  lastPerformance: SECOND,
  lastCheckedOn: null,
});

/**
 * Adds an event with every field filled. With a `sender` somebody sent it, with
 * a `source` it was collected. `changes` is the event that it would change.
 */
export async function addEvent(
  title: string,
  {
    published = false,
    cancelled = false,
    source = null as string | null,
    sender = null as string | null,
    decision = null as "approved" | "refused" | null,
    reason = null as string | null,
    changes = null as string | null,
    submitted = "2026-01-01 10:00+00",
  } = {},
) {
  const id = randomUUID();
  const text = (value: string | null) => (value === null ? "null" : `'${value}'`);
  const all = expectedDetails(id, title);
  await runSql(
    `insert into public.events
        (id, title, category, area, age_min, age_max, price_min, price_max,
          description, venue, address, organiser, organiser_url, is_published,
          cancelled_at, source, source_key, checked_at)
      values ('${id}', '${title}', '${all.category}', '${all.area}',
        ${all.ageMin}, ${all.ageMax}, ${all.priceMin}, ${all.priceMax},
        '${all.description}', '${all.venue}', '${all.address}',
        '${all.organiser}', '${all.organiserUrl}', ${published},
        ${cancelled ? "now()" : "null"}, ${text(source)},
        ${source ? `'${id}', '2097-01-01 05:00+00'` : "null, null"})`,
    `insert into public.event_performances (event_id, starts_at, ends_at)
      values ${all.performances
        .map(({ startsAt, endsAt }) => `('${id}', '${startsAt}', ${text(endsAt)})`)
        .join(", ")}`,
    ...(sender
      ? [
          `insert into public.event_submissions
              (event_id, contact_email, fingerprint, decision, decided_at,
                refusal_reason, changes_event, submitted_at)
            values ('${id}', '${sender}', sha256('${id}'), ${text(decision)},
              ${decision ? "now()" : "null"}, ${text(reason)}, ${text(changes)},
              '${submitted}')`,
        ]
      : []),
  );
  return id;
}

/**
 * Stores the site's key of the tests, and an admin if one is given. Returns the
 * statements that bring back what the local site had.
 */
export async function storeSecrets(admin?: string) {
  const [before] = await selectSql(
    `select (select encode(key_hash, 'hex') from public.site_keys) as key,
      (select encode(email_hash, 'hex') from public.site_admins) as admin`,
  );
  await runSql(
    `perform public.set_site_key('${sha256(env.SITE_KEY)}')`,
    ...(admin ? [`perform public.set_site_admin('${sha256(admin)}')`] : []),
  );
  return [
    before.key
      ? `perform public.set_site_key('${before.key}')`
      : "delete from public.site_keys",
    ...(admin
      ? [
          before.admin
            ? `perform public.set_site_admin('${before.admin}')`
            : "perform public.set_site_admin(null)",
        ]
      : []),
  ];
}
