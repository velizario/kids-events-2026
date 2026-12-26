// The app casts the database's JSON answers to types that are written by hand.
// These tests read real answers through the app's own code, so that a column
// that is renamed or missing fails one of them.
import { createHmac, randomUUID } from "node:crypto";
import { RouterContextProvider } from "react-router";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

import {
  askAsAdmin,
  loadAdminEvent,
  loadOverview,
  loadSiteUse,
} from "../../app/lib/admin.server";
import { loadEventDetails } from "../../app/lib/event-details.server";
import {
  loadMyEvent,
  loadMyEvents,
} from "../../app/lib/organiser-account.server";
import {
  type Organiser,
  organiserSession,
} from "../../app/lib/organiser-session.server";
import { loadReview } from "../../app/lib/review.server";
import { addEvent, expectedDetails, storeSecrets } from "./app-records";
import { env } from "./cloudflare-workers";
import { runSql, selectSql, signInWithCode } from "./database";

// Every title, source and address has these, so that all records can be found.
const TITLE = "Test answers";
const SOURCE = "test-answers";
const ADMIN = "admin@answers.example.test";
const ANA = "ana@answers.example.test";
const BLOCKED = "blocked@answers.example.test";

const removeAll = [
  `delete from public.events where title like '${TITLE}%'`,
  `delete from public.collection_sources where name = '${SOURCE}'`,
  `delete from public.blocked_senders where email like '%@answers.example.test'`,
];

const request = new Request("http://localhost:5173/");
let admin: Organiser;
let ana: Organiser;
let restoreSecrets: string[] = [];

async function signIn(email: string): Promise<Organiser> {
  const { data } = await (await signInWithCode(email)).auth.getSession();
  const { access_token, refresh_token } = data.session!;
  return { email, accessToken: access_token, refreshToken: refresh_token };
}

/** How an admin's page asks, with the session that `withOrganiser` makes. */
function askAdmin() {
  const context = new RouterContextProvider();
  context.set(organiserSession, {
    organiser: admin,
    isUnclear: false,
    start() {},
    end() {},
  });
  return askAsAdmin(request, context, "/admin", "admin_page_not_loaded");
}

beforeAll(async () => {
  await runSql(...removeAll);
  restoreSecrets = await storeSecrets(ADMIN);
  [admin, ana] = await Promise.all([signIn(ADMIN), signIn(ANA)]);
});

beforeEach(() => runSql(...removeAll));

afterAll(async () => {
  await runSql(
    ...removeAll,
    `delete from auth.users where email like '%@answers.example.test'`,
    ...restoreSecrets,
  );
});

test("admin_overview: what waits, the sources and the blocked senders", async () => {
  const published = await addEvent(`${TITLE} public`, { published: true });
  const waiting = await addEvent(`${TITLE} waiting`, { sender: ANA });
  const change = await addEvent(`${TITLE} change`, {
    sender: ANA,
    changes: published,
    submitted: "2026-01-02 10:00+00",
  });
  await runSql(
    `insert into public.collection_sources
        (name, is_enabled, has_permission, last_success_at)
      values ('${SOURCE}', true, false, '2097-01-01 05:00+00')`,
    `insert into public.blocked_senders (email, reason, blocked_at)
      values ('${BLOCKED}', 'Измислена причина', '2097-01-05 08:00+00')`,
  );

  const overview = (await loadOverview(askAdmin()))!;

  const entry = (eventId: string, title: string, isChange: boolean) => {
    const code = createHmac("sha256", env.SITE_KEY)
      .update(eventId)
      .digest("base64url");
    return {
      eventId,
      title,
      startsAt: "2097-03-10T09:00:00+00:00",
      isChange,
      reviewLink: `${env.SITE_URL}/review-event/${eventId}?code=${code}`,
    };
  };
  expect({
    ...overview,
    waiting: overview.waiting.filter(({ title }) => title.startsWith(TITLE)),
    sources: overview.sources.filter(({ name }) => name === SOURCE),
    blocked: overview.blocked.filter(({ email }) => email === BLOCKED),
  }).toEqual({
    waiting: [
      entry(waiting, `${TITLE} waiting`, false),
      entry(change, `${TITLE} change`, true),
    ],
    sources: [
      {
        name: SOURCE,
        isEnabled: true,
        hasPermission: false,
        lastSuccessAt: "2097-01-01T05:00:00+00:00",
      },
    ],
    blocked: [{ email: BLOCKED, blockedAt: "2097-01-05T08:00:00+00:00" }],
  });
});

test("admin_site_use: the reports and the counts", async () => {
  const eventId = await addEvent(`${TITLE} reported`, { published: true });
  const id = randomUUID();
  // Marked as sent, so that no other test's run sends it.
  await runSql(
    `insert into public.event_reports
        (id, event_id, kind, message, reported_at, sent_at)
      values ('${id}', '${eventId}', 'place', 'Друга зала',
        '2097-01-05 08:00+00', now())`,
  );
  const saved = await selectSql(
    "select day::text, kind, amount from public.daily_counts",
  );
  const before = (await loadSiteUse(askAdmin()))!.counts;
  const today = "(now() at time zone 'Europe/Sofia')::date";
  let use;
  try {
    await runSql(
      `insert into public.daily_counts as c (day, kind, amount) values
          (${today}, 'visit', 1), (${today}, 'view', 2), (${today}, 'click', 3),
          (${today} - 10, 'visit', 10), (${today} - 10, 'view', 20),
          (${today} - 10, 'click', 30)
        on conflict (day, kind) do update
          set amount = c.amount + excluded.amount`,
    );
    use = (await loadSiteUse(askAdmin()))!;
  } finally {
    await runSql(
      "delete from public.daily_counts",
      ...saved.map(
        ({ day, kind, amount }) =>
          `insert into public.daily_counts values ('${day}', '${kind}', ${amount})`,
      ),
    );
  }

  const { week, month } = before;
  expect({
    ...use,
    reports: use.reports.filter((report) => report.eventId === eventId),
  }).toEqual({
    reports: [
      {
        id,
        eventId,
        title: `${TITLE} reported`,
        kind: "place",
        message: "Друга зала",
        reportedAt: "2097-01-05T08:00:00+00:00",
      },
    ],
    counts: {
      week: {
        visit: week.visit + 1,
        view: week.view + 2,
        click: week.click + 3,
      },
      month: {
        visit: month.visit + 11,
        view: month.view + 22,
        click: month.click + 33,
      },
    },
  });
});

test("admin_event: a sent event, a collected one and none", async () => {
  const sent = await addEvent(`${TITLE} hidden`, {
    sender: BLOCKED,
    decision: "approved",
  });
  const collected = await addEvent(`${TITLE} collected`, {
    published: true,
    cancelled: true,
    source: SOURCE,
  });
  // Afterwards, or the event would be refused at once.
  await runSql(
    `insert into public.blocked_senders (email, reason)
      values ('${BLOCKED}', 'Измислена причина')`,
  );
  const ask = askAdmin();

  expect(await loadAdminEvent(ask, sent)).toEqual({
    event: expectedDetails(sent, `${TITLE} hidden`),
    state: "hidden",
    isPublished: false,
    canShow: true,
    source: null,
    contactEmail: BLOCKED,
    isSenderBlocked: true,
  });
  expect(await loadAdminEvent(ask, collected)).toEqual({
    event: {
      ...expectedDetails(collected, `${TITLE} collected`),
      lastCheckedOn: "2097-01-01",
      isCancelled: true,
    },
    state: "cancelled",
    isPublished: true,
    canShow: false,
    source: SOURCE,
    contactEmail: null,
    isSenderBlocked: false,
  });
  expect(await loadAdminEvent(ask, randomUUID())).toBe("notFound");
});

test("submission_for_review: an event and a change of an event", async () => {
  const published = await addEvent(`${TITLE} public`, {
    published: true,
    cancelled: true,
  });
  const change = await addEvent(`${TITLE} change`, {
    sender: ANA,
    changes: published,
  });
  const refused = await addEvent(`${TITLE} refused`, {
    sender: ANA,
    decision: "refused",
    reason: "Измислена причина",
  });
  const load = (id: string) =>
    loadReview(request, env.SITE_KEY, id, AbortSignal.timeout(10_000));
  const review = {
    contactEmail: ANA,
    decision: null,
    isPublished: false,
    refusalReason: null,
    isOver: false,
    changes: null,
  };

  expect(await load(refused)).toEqual({
    status: "found",
    review: {
      ...review,
      event: expectedDetails(refused, `${TITLE} refused`),
      decision: "refused",
      refusalReason: "Измислена причина",
    },
  });
  expect(await load(change)).toEqual({
    status: "found",
    review: {
      ...review,
      event: expectedDetails(change, `${TITLE} change`),
      changes: {
        event: {
          ...expectedDetails(published, `${TITLE} public`),
          isCancelled: true,
        },
        isPublished: true,
      },
    },
  });
});

/** Ana's cancelled event with a refused change of it, and a refused event. */
async function addAnasEvents() {
  const cancelled = await addEvent(`${TITLE} cancelled`, {
    sender: ANA,
    decision: "approved",
    published: true,
    cancelled: true,
  });
  await addEvent(`${TITLE} change`, {
    sender: ANA,
    changes: cancelled,
    decision: "refused",
    reason: "Причина за промяната",
  });
  const refused = await addEvent(`${TITLE} refused`, {
    sender: ANA,
    decision: "refused",
    reason: "Причина за събитието",
  });
  return { cancelled, refused };
}

const refusedChange = {
  changeState: "refused",
  changeRefusalReason: "Причина за промяната",
};

test("my_events: an organiser's events", async () => {
  const { cancelled, refused } = await addAnasEvents();
  // The list starts with the event whose last date is latest.
  await runSql(
    `insert into public.event_performances (event_id, starts_at)
      values ('${refused}', '2097-04-01 09:00+00')`,
  );
  const listed = { category: "theatre", startsAt: "2097-03-10T09:00:00+00:00" };

  expect(await loadMyEvents(request, ana)).toEqual([
    {
      ...listed,
      eventId: refused,
      title: `${TITLE} refused`,
      state: "refused",
      refusalReason: "Причина за събитието",
      changeState: null,
      changeRefusalReason: null,
    },
    {
      ...listed,
      ...refusedChange,
      eventId: cancelled,
      title: `${TITLE} cancelled`,
      state: "cancelled",
      refusalReason: null,
    },
  ]);
});

test("my_event: one of them with all its details", async () => {
  const { cancelled, refused } = await addAnasEvents();

  expect(await loadMyEvent(request, ana, cancelled)).toEqual({
    ...refusedChange,
    event: {
      ...expectedDetails(cancelled, `${TITLE} cancelled`),
      isCancelled: true,
    },
    state: "cancelled",
    refusalReason: null,
  });
  expect(await loadMyEvent(request, ana, refused)).toEqual({
    event: expectedDetails(refused, `${TITLE} refused`),
    state: "refused",
    refusalReason: "Причина за събитието",
    changeState: null,
    changeRefusalReason: null,
  });
});

test("event_details: an event's own page", async () => {
  const id = await addEvent(`${TITLE} page`, {
    published: true,
    cancelled: true,
    source: SOURCE,
  });

  // A month after the last check, which the page then says.
  const loaded = await loadEventDetails(
    request,
    id,
    new Date("2097-02-01T00:00:00Z"),
  );

  expect(loaded).toEqual({
    status: "found",
    event: {
      ...expectedDetails(id, `${TITLE} page`),
      uncheckedSince: "2097-01-01",
      lastCheckedOn: "2097-01-01",
      isCancelled: true,
    },
  });
});
