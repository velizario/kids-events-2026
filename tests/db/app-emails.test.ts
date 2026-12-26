// As app-answers.test.ts, for what is due to be emailed. The app writes each
// email from the database's answer; it is compared with the email that it would
// write from the values that the test stored.
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

import { reviewLink } from "../../app/lib/review-link.server";
import { sendAllDueEmails } from "../../app/lib/send-emails.server";
import {
  aboutSource,
  approvedEmail,
  refusedEmail,
  reportEmail,
  reviewEmail,
} from "../../app/texts/emails-bg";
import { CONTACT_EMAIL } from "../../app/texts/privacy-bg";
import { startStandInEmailService } from "../stand-in-email-service";
import { addEvent, expectedDetails, storeSecrets } from "./app-records";
import { env } from "./cloudflare-workers";
import { runSql, selectSql } from "./database";

// Every title and source has these, so that all records can be found.
const TITLE = "Test app-emails";
const SOURCE = "test-app-emails";
const SENDER = "sender@app-emails.example.test";

const removeAll = [
  `delete from public.events where title like '${TITLE}%'`,
  `delete from public.collection_sources where name = '${SOURCE}'`,
];

// A run takes everything that is due, whoever's it is. So what others have is
// moved a thousand years ahead while the tests run, and then back exactly. A
// source that is moved like that isn't quiet, and its alerts stay valid. A run
// that was interrupted is put right by the next one.
const AWAY = "interval '8760000 hours'";
const MOVED = [
  ["event_emails", "next_attempt_at"],
  ["event_reports", "next_attempt_at"],
  ["source_alerts", "next_attempt_at", "quiet_since"],
  ["collection_sources", "enabled_at", "last_success_at"],
];
const move = (sign: "+" | "-") =>
  MOVED.map(([table, ...columns]) => {
    const set = columns.map((column) => `${column} = ${column} ${sign} ${AWAY}`);
    const moved = sign === "-" ? ` where ${columns[0]} > '2900-01-01'` : "";
    return `update public.${table} set ${set.join(", ")}${moved}`;
  });

// A run also deletes emails and alerts that nobody needs any more, due or not.
const saveDeletable = () =>
  Promise.all(
    ["event_emails", "source_alerts"].map(async (table) => {
      const rows = await selectSql(`select * from public.${table}`);
      return `insert into public.${table}
        select * from json_populate_recordset(null::public.${table},
          $rows$${JSON.stringify(rows)}$rows$)
        on conflict do nothing`;
    }),
  );

let service: Awaited<ReturnType<typeof startStandInEmailService>>;
let restore: string[] = [];

beforeAll(async () => {
  service = await startStandInEmailService();
  env.EMAIL_API_URL = service.url;
  await runSql(...removeAll, ...move("-"));
  const deleted = await saveDeletable();
  restore = [...move("-"), ...deleted, ...(await storeSecrets())];
  await runSql(...move("+"));
});

beforeEach(async () => {
  await runSql(...removeAll);
  service.requests.length = 0;
});

afterAll(async () => {
  try {
    await runSql(...removeAll, ...restore);
  } finally {
    await service.stop();
  }
});

/** What the app hands to the service for one email. */
const handed = (to: string, email: object, replyTo?: string) => ({
  from: expect.any(String),
  to: [to],
  ...(replyTo && { reply_to: replyTo }),
  ...email,
});
const sent = () => service.requests.map(({ email }) => email);
// Without its ID, an email is handed over but stays due, and goes out again.
// What others have is moved away, so these are the test's own rows.
const unsent = (table: string) =>
  selectSql(
    `select * from public.${table}
      where sent_at is null and next_attempt_at < '2900-01-01'`,
  );
const eventUrl = (id: string) => `${env.SITE_URL}/events/${id}`;
const link = (id: string) =>
  reviewLink({ siteKey: env.SITE_KEY, siteUrl: env.SITE_URL }, id);

test("take_due_emails: a sent event, a change and the decisions", async () => {
  const published = await addEvent(`${TITLE} public`, { published: true });
  const waiting = await addEvent(`${TITLE} waiting`, { sender: SENDER });
  const change = await addEvent(`${TITLE} change`, {
    sender: SENDER,
    changes: published,
  });
  const approved = await addEvent(`${TITLE} approved`, {
    sender: SENDER,
    decision: "approved",
    published: true,
  });
  await addEvent(`${TITLE} approved change`, {
    sender: SENDER,
    decision: "approved",
    changes: published,
  });
  await addEvent(`${TITLE} refused`, {
    sender: SENDER,
    decision: "refused",
    reason: "Измислена причина",
  });

  await sendAllDueEmails();

  const toSender = (email: object) => handed(SENDER, email, CONTACT_EMAIL);
  expect(sent()).toEqual([
    handed(
      env.ADMIN_EMAIL,
      reviewEmail(
        expectedDetails(waiting, `${TITLE} waiting`),
        await link(waiting),
      ),
    ),
    handed(
      env.ADMIN_EMAIL,
      reviewEmail(
        expectedDetails(change, `${TITLE} change`),
        await link(change),
        {
          event: expectedDetails(published, `${TITLE} public`),
          url: eventUrl(published),
        },
      ),
    ),
    toSender(approvedEmail(`${TITLE} approved`, eventUrl(approved))),
    // About the public event, not about the change's own record.
    toSender(
      approvedEmail(
        `${TITLE} approved change`,
        `${env.SITE_URL}/my-events/${published}`,
        true,
      ),
    ),
    toSender(refusedEmail(`${TITLE} refused`, "Измислена причина")),
  ]);
  expect(await unsent("event_emails")).toEqual([]);
});

test("take_due_reports: what a visitor reports", async () => {
  const id = await addEvent(`${TITLE} reported`, { published: true });
  await runSql(
    `insert into public.event_reports (event_id, kind, message)
      values ('${id}', 'price', 'По-скъпо е')`,
  );

  await sendAllDueEmails();

  const report = {
    title: `${TITLE} reported`,
    problem: "price" as const,
    message: "По-скъпо е",
    organiserUrl: expectedDetails(id, TITLE).organiserUrl,
  };
  expect(sent()).toEqual([
    handed(
      env.ADMIN_EMAIL,
      reportEmail(report, {
        eventUrl: eventUrl(id),
        adminUrl: `${env.SITE_URL}/admin/events/${id}`,
      }),
    ),
  ]);
  expect(await unsent("event_reports")).toEqual([]);
});

test("take_due_alerts: a quiet source", async () => {
  await runSql(
    `insert into public.collection_sources
        (name, is_enabled, enabled_at, last_success_at)
      values ('${SOURCE}', true, '2020-01-01', '2026-01-05 08:17+00')`,
  );

  await sendAllDueEmails();

  // Long enough ago that its events have left the list.
  expect(sent()).toEqual([
    handed(
      env.ADMIN_EMAIL,
      aboutSource("hidden", SOURCE, "2026-01-05T08:17:00Z"),
    ),
  ]);
  expect(await unsent("source_alerts")).toEqual([]);
});
