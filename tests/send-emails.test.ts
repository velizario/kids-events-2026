import { readFileSync } from "node:fs";
import type { RequestListener } from "node:http";

import { parse } from "node-html-parser";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";

import { sofiaDay } from "../app/domain/event-details";
import { isReviewCode } from "../app/lib/review-link.server";
import { CONTACT_EMAIL } from "../app/texts/privacy-bg";
import { startApp } from "./app-server";
import { startStandInDatabase } from "./stand-in-database";
import { startStandInEmailService } from "./stand-in-email-service";

// Runs the real app with a stand-in for the database and one for Resend.
let database: Awaited<ReturnType<typeof startStandInDatabase>>;
let service: Awaited<ReturnType<typeof startStandInEmailService>>;
let app: Awaited<ReturnType<typeof startApp>>;

const SITE_KEY = "made-up-key-of-the-site-0123456789";
const settings = () => ({
  SITE_KEY,
  SITE_URL: "https://events.example.test",
  RESEND_API_KEY: "re_made_up",
  EMAIL_FROM: "events@example.test",
  ADMIN_EMAIL: "admin@example.test",
  EMAIL_API_URL: service.url,
});

beforeAll(async () => {
  database = await startStandInDatabase();
  service = await startStandInEmailService();
});

afterAll(async () => {
  await service?.stop();
  await database?.stop();
});

/** On Windows each of the calls takes 2 seconds to find nobody there. */
const UNREACHABLE_LIMIT = 20_000;

/** Sends an event as a visitor does. */
async function sendEvent(title = "Ателие за маски") {
  const inAMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const response = await fetch(new URL("/submit-event", app.siteUrl), {
    method: "POST",
    redirect: "manual",
    body: new URLSearchParams({
      intent: "send",
      title,
      category: "workshop",
      description: "Децата правят маски.",
      day: sofiaDay(inAMonth.toISOString()),
      start: "11:00",
      venue: "Работилница Пример",
      address: "ул. Примерна 1",
      ageMin: "4",
      organiser: "Клуб Пример",
      contactEmail: "sender@example.test",
    }),
  });
  await response.text();
  return response;
}

/** Starts the scheduled run, as Cloudflare does, and waits for its end. */
async function runOnSchedule() {
  const response = await fetch(
    new URL("/cdn-cgi/handler/scheduled", app.siteUrl),
  );
  expect(await response.text()).toBe("ok");
}

async function confirmation() {
  const response = await fetch(new URL("/submit-event/sent", app.siteUrl));
  return parse(await response.text()).querySelector("main")!.text;
}

const id = (number: number) =>
  `5eed0000-0000-4000-8000-${String(number).padStart(12, "0")}`;

/** Adds due emails about refused events, numbered from 1. */
function addRefusals(count: number) {
  for (let number = 1; number <= count; number++) {
    database.addEmail({
      id: id(number),
      event_id: id(100 + number),
      kind: "refused",
      title: `Събитие ${number}`,
      refusal_reason: null,
      to: `sender-${number}@example.test`,
    });
  }
}

const receivers = () => service.requests.map(({ email }) => email.to);
const problems = () => database.emails.map(({ problem }) => problem);

/** The log entries about emails, once there are so many. */
async function entries(count: number) {
  const found = () =>
    app.logged.flatMap((line) => /\{"event":"email.*\}/.exec(line)?.[0] ?? []);
  await expect.poll(found, { timeout: 5_000 }).toHaveLength(count);
  return found().map((entry) => JSON.parse(entry));
}

const RUN_ID = expect.stringMatching(/^[0-9a-f-]{36}$/);

describe("with email settings", () => {
  beforeAll(async () => {
    app = await startApp({ database, emailSettings: settings() });
  }, 60_000);
  afterAll(() => app?.stop());

  beforeEach(() => {
    app.reset();
    service.requests.length = 0;
    service.accept();
  });

  test("a sent event is emailed to the admin, with its link", async () => {
    const response = await sendEvent();

    expect(response.status).toBe(303);
    await expect.poll(() => database.emails[0].isSent).toBe(true);
    expect(service.requests).toHaveLength(1);
    const [{ headers, email }] = service.requests;
    const { id: emailId, event_id } = database.emails[0].due;
    expect(headers).toMatchObject({
      authorization: "Bearer re_made_up",
      "content-type": "application/json",
      "idempotency-key": emailId,
      // Resend refuses a request without it.
      "user-agent": "kids-events",
    });
    expect(email).toMatchObject({
      from: "Детски събития в София <events@example.test>",
      to: ["admin@example.test"],
      subject: "Ново събитие за преглед: Ателие за маски",
    });
    expect(email).not.toHaveProperty("reply_to");
    expect(JSON.stringify(email)).not.toContain("sender@example.test");
    for (const body of [email.text, email.html]) {
      const [, code] = new RegExp(
        `https://events\\.example\\.test/review-event/${event_id}\\?code=([\\w-]+)`,
      ).exec(body)!;
      expect(await isReviewCode(SITE_KEY, event_id, code)).toBe(true);
    }
    expect(database.calls.slice(1)).toEqual([
      { path: "/rest/v1/rpc/take_due_emails", body: { site_key: SITE_KEY } },
      {
        path: "/rest/v1/rpc/record_email_result",
        body: {
          site_key: SITE_KEY,
          email_id: emailId,
          was_sent: true,
          problem: "",
        },
      },
    ]);
  });

  test("the same event sent twice gives one email", async () => {
    await sendEvent();
    await sendEvent();
    await runOnSchedule();

    expect(service.requests).toHaveLength(1);
  });

  test("the sender of a published event gets a link to its page", async () => {
    database.addEmail({
      id: id(1),
      event_id: id(2),
      kind: "approved",
      title: "Ателие за маски",
      refusal_reason: null,
      to: "sender@example.test",
    });

    await runOnSchedule();

    const [{ email }] = service.requests;
    expect(email).toMatchObject({
      to: ["sender@example.test"],
      // The admin's address isn't shown to strangers.
      reply_to: CONTACT_EMAIL,
      subject: "Събитието ви е публикувано: Ателие за маски",
    });
    expect(email.text).toContain(`https://events.example.test/events/${id(2)}`);
    expect(JSON.stringify(email)).not.toMatch(/admin@|code=/);
  });

  test("the sender of a refused event gets the reason", async () => {
    database.addEmail({
      id: id(1),
      event_id: id(2),
      kind: "refused",
      title: "Ателие за маски",
      refusal_reason: "Събитието е за възрастни.",
      to: "sender@example.test",
    });

    await runOnSchedule();

    const [{ email }] = service.requests;
    expect(email).toMatchObject({
      to: ["sender@example.test"],
      reply_to: CONTACT_EMAIL,
      subject: "Събитието ви не беше прието: Ателие за маски",
    });
    expect(email.text).toContain("Причина: Събитието е за възрастни.");
    expect(JSON.stringify(email)).not.toMatch(/admin@|code=/);
  });

  test("a change: the admin gets what differs, and the organiser the result", async () => {
    await sendEvent();
    await expect.poll(() => database.emails[0].isSent).toBe(true);
    const event = database.reviews[0];
    service.requests.length = 0;
    database.addEmail({
      id: id(1),
      event_id: id(2),
      kind: "review",
      is_change: true,
      event: { ...event, venue: "Нова зала", changes: event },
    });
    for (const [number, kind] of [
      [3, "approved"],
      [4, "refused"],
    ] as const) {
      database.addEmail({
        id: id(number),
        event_id: event.event_id,
        kind,
        is_change: true,
        title: event.title,
        refusal_reason: null,
        to: "sender@example.test",
      });
    }

    await runOnSchedule();

    const page = `https://events.example.test/events/${event.event_id}`;
    const [review, approved, refused] = service.requests.map(
      ({ email }) => email,
    );
    expect(review.subject).toMatch(/^Промяна за преглед/);
    expect(review.text).toContain("ще стане „Нова зала“");
    expect(review.text).toContain(page);
    expect(review.text).toContain(`/review-event/${id(2)}?code=`);
    expect(approved.subject).toMatch(/^Промяната е приета/);
    // Works also if the event is hidden.
    expect(approved.text).toContain(
      `https://events.example.test/my-events/${event.event_id}`,
    );
    expect(approved.text).not.toContain(page);
    expect(refused.subject).toMatch(/^Промяната не беше приета/);
  });

  test("a service that is down keeps nobody waiting, and gets the same email later", async () => {
    service.answerWith((request) => request.socket.destroy());

    const response = await sendEvent();

    expect(response.status).toBe(303);
    await expect.poll(problems).toEqual(["no_answer"]);
    expect(database.emails[0].isSent).toBe(false);

    // The pause isn't over yet.
    service.accept();
    await runOnSchedule();
    expect(service.requests).toHaveLength(1);

    database.endPauses();
    await runOnSchedule();
    expect(database.emails[0]).toMatchObject({ isSent: true, attempts: 2 });
    const [first, second] = service.requests;
    expect(second.headers["idempotency-key"]).toBe(
      first.headers["idempotency-key"],
    );
    expect(second.email).toEqual(first.email);
  });

  test("a service that never answers is given up after 10 seconds, and the sender doesn't wait for it", async () => {
    service.answerWith(() => {});
    const start = Date.now();

    const response = await sendEvent();

    expect(response.status).toBe(303);
    expect(Date.now() - start).toBeLessThan(5_000);
    await expect
      .poll(problems, { timeout: 15_000 })
      .toEqual(["no_answer"]);
    expect(Date.now() - start).toBeGreaterThan(9_000);
  }, 30_000);

  test("at the limit of the service the rest wait for a later run", async () => {
    addRefusals(3);
    service.refuseWith(429);

    await runOnSchedule();

    expect(receivers()).toEqual([["sender-1@example.test"]]);
    expect(problems()).toEqual(["status_429", null, null]);

    service.accept();
    database.endPauses();
    await runOnSchedule();
    expect(database.emails.every(({ isSent }) => isSent)).toBe(true);
    expect(service.requests).toHaveLength(4);
  });

  test("an email that fails doesn't stop the others", async () => {
    addRefusals(3);
    service.answerWith((_request, response) => {
      response.statusCode = service.requests.length === 2 ? 500 : 200;
      response.end('{"id":"accepted"}');
    });

    await runOnSchedule();

    expect(problems()).toEqual([null, "status_500", null]);
    expect(database.emails.map(({ isSent }) => isSent)).toEqual([
      true,
      false,
      true,
    ]);
  });

  test("neither does one that can't be written", async () => {
    const event = { title: "Ателие за маски" };
    database.addEmail({
      id: id(9),
      event_id: id(10),
      kind: "review",
      // @ts-expect-error: details that the site doesn't know how to read.
      event,
    });
    addRefusals(1);

    await runOnSchedule();

    expect(problems()).toEqual(["not_written", null]);
    expect(database.emails[1].isSent).toBe(true);
  });

  test.each([
    ["isn't JSON", (_request, response) => response.end("<p>OK</p>")],
    ["names no email", (_request, response) => response.end("{}")],
  ] satisfies [string, RequestListener][])(
    "an answer that %s doesn't count as sent",
    async (_what, listener) => {
      addRefusals(1);
      service.answerWith(listener);

      await runOnSchedule();

      expect(database.emails[0].isSent).toBe(false);
      expect(problems()).toEqual(["broken_answer"]);
    },
  );

  test("the log names the kind, the try and the problem, and nobody", async () => {
    addRefusals(2);
    service.refuseWith(403);

    await runOnSchedule();

    const logged = await entries(2);
    expect(logged).toEqual([1, 2].map(() => ({
      event: "email_failed",
      runId: RUN_ID,
      kind: "refused",
      attempt: 1,
      problem: "status_403",
    })));
    expect(logged[0].runId).toBe(logged[1].runId);
    expect(app.logged.join("\n")).not.toMatch(
      /example\.test|Събитие|re_made_up|made-up-key/,
    );
  });

  test("a database that refuses the key is logged by its code", async () => {
    database.answerWith((_request, response) => {
      response.statusCode = 401;
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify({ code: "42501", message: SITE_KEY }));
    });

    await runOnSchedule();

    expect(await entries(1)).toEqual([
      { event: "emails_not_taken", runId: RUN_ID, problem: "database_42501" },
    ]);
    expect(app.logged.join("\n")).not.toContain(SITE_KEY);
    expect(service.requests).toEqual([]);
  });

  test("a database that can't be reached is logged, and breaks nothing", async () => {
    await database.whileUnreachable(runOnSchedule);

    expect(await entries(1)).toEqual([
      { event: "emails_not_taken", runId: RUN_ID, problem: "database_failed" },
    ]);
  }, UNREACHABLE_LIMIT);

  test.each(["null", "{}"])(
    "an answer of the database that is no list is logged: %s",
    async (answer) => {
      database.answerWith((_request, response) => {
        response.setHeader("Content-Type", "application/json");
        response.end(answer);
      });

      await runOnSchedule();

      expect(await entries(1)).toEqual([
        { event: "emails_not_taken", runId: RUN_ID, problem: "database_failed" },
      ]);
    },
  );

  test("a result that can't be stored is logged, and the others are sent", async () => {
    const due = [1, 2].map((number) => ({
      id: id(number),
      event_id: id(100 + number),
      kind: "refused",
      attempt: 1,
      title: "Събитие",
      refusal_reason: null,
      to: "sender@example.test",
    }));
    database.answerWith((_request, response) => {
      const isTaking = database.calls.at(-1)!.path.endsWith("take_due_emails");
      response.statusCode = isTaking ? 200 : 500;
      response.setHeader("Content-Type", "application/json");
      response.end(isTaking ? JSON.stringify(due) : "{}");
    });

    await runOnSchedule();

    expect(service.requests).toHaveLength(2);
    expect(await entries(2)).toEqual([1, 2].map(() => ({
      event: "email_result_not_stored",
      runId: RUN_ID,
      kind: "refused",
      attempt: 1,
      problem: "database_failed",
    })));
  });

  describe("about a quiet source", () => {
    const quiet = {
      id: id(20),
      kind: "quiet" as const,
      source: "sofia-puppet-theatre",
      last_success_at: "2026-12-19T03:17:00Z",
    };

    test("the scheduled run emails the admin once", async () => {
      database.addAlert(quiet);

      await runOnSchedule();
      database.endPauses();
      await runOnSchedule();

      expect(database.alerts[0].isSent).toBe(true);
      expect(service.requests).toHaveLength(1);
      const [{ headers, email }] = service.requests;
      expect(headers).toMatchObject({ "idempotency-key": quiet.id });
      expect(email).toMatchObject({
        to: ["admin@example.test"],
        subject: expect.stringContaining("Столичен куклен театър"),
      });
    });

    test("Email service is down: it is tried again", async () => {
      database.addAlert(quiet);
      service.refuseWith(500);
      await runOnSchedule();
      expect(database.alerts[0].problem).toBe("status_500");
      expect(await entries(1)).toEqual([
        {
          event: "email_failed",
          runId: RUN_ID,
          kind: "quiet",
          attempt: 1,
          problem: "status_500",
        },
      ]);

      service.accept();
      database.endPauses();
      await runOnSchedule();

      expect(database.alerts[0].isSent).toBe(true);
    });

    test("a run after a visitor's request doesn't ask for it", async () => {
      database.addAlert(quiet);

      await sendEvent();

      await expect.poll(() => database.emails[0]?.isSent).toBe(true);
      expect(database.alerts[0].attempts).toBe(0);
    });

    test("emails about events that fail don't stop it", async () => {
      addRefusals(1);
      database.addAlert(quiet);
      service.answerWith((_request, response) => {
        response.statusCode = service.requests.length === 1 ? 500 : 200;
        response.end('{"id":"accepted"}');
      });

      await runOnSchedule();

      expect(database.emails[0].isSent).toBe(false);
      expect(database.alerts[0].isSent).toBe(true);
    });

    test("at the limit of the service nothing more is taken", async () => {
      addRefusals(1);
      database.addAlert(quiet);
      service.refuseWith(429);

      await runOnSchedule();

      expect(service.requests).toHaveLength(1);
      expect(database.alerts[0].attempts).toBe(0);
    });

    test("a database that doesn't give them is logged", async () => {
      addRefusals(1);
      await runOnSchedule();
      await database.whileUnreachable(runOnSchedule);

      expect(app.logged.join("\n")).toMatch(
        /\{"event":"alerts_not_taken","runId":"[0-9a-f-]{36}","problem":"database_failed"\}/,
      );
    }, UNREACHABLE_LIMIT);
  });

  test("the confirmation promises the result by email, also when reloaded", async () => {
    for (let time = 0; time < 2; time++) {
      const text = await confirmation();
      expect(text).toContain("публично едва след като го одобрим");
      expect(text).toContain("Ще ви изпратим имейл с резултата.");
    }
    expect(service.requests).toEqual([]);
    expect(database.calls).toEqual([]);
  });
});

test("with only some settings nothing is sent, and the log names the others", async () => {
  app = await startApp({
    database,
    emailSettings: {
      ...settings(),
      SITE_URL: "",
      RESEND_API_KEY: "",
      ADMIN_EMAIL: "no address",
    },
  });
  try {
    app.reset();
    service.requests.length = 0;

    // Anyone can open it, so it must not fill the log.
    expect(await confirmation()).not.toMatch(/имейл/i);
    await runOnSchedule();

    const logged = await entries(1);
    expect(logged).toEqual([
      {
        event: "email_settings_wrong",
        settings: ["SITE_URL", "RESEND_API_KEY", "ADMIN_EMAIL"],
      },
    ]);
    expect(app.logged.join("\n")).not.toMatch(/no address|made-up-key/);
    expect(database.calls).toEqual([]);
  } finally {
    await app.stop();
  }
}, 60_000);

test("a site whose settings are all `off` works like one without them", async () => {
  app = await startApp({
    database,
    emailSettings: {
      SITE_KEY: "off",
      SITE_URL: "off",
      RESEND_API_KEY: "off",
      EMAIL_FROM: "off",
      ADMIN_EMAIL: "off",
      EMAIL_API_URL: "off",
    },
  });
  try {
    app.reset();
    service.requests.length = 0;
    database.calls.length = 0;

    expect((await sendEvent("Ателие за шапки")).status).toBe(303);
    expect(await confirmation()).not.toMatch(/имейл/i);
    await runOnSchedule();

    // Only the event was stored.
    expect(database.calls).toHaveLength(1);
    expect(service.requests).toEqual([]);
    await entries(0);
  } finally {
    await app.stop();
  }
}, 60_000);

test("an event sent without settings is emailed once they are added", async () => {
  app = await startApp({ database });
  try {
    app.reset();
    service.requests.length = 0;
    service.accept();

    expect((await sendEvent()).status).toBe(303);
    await runOnSchedule();

    expect(database.submissions).toHaveLength(1);
    expect(database.calls).toHaveLength(1);
    expect(await confirmation()).not.toMatch(/имейл/i);
    // A site without settings is as it should be.
    await entries(0);
  } finally {
    await app.stop();
  }

  app = await startApp({ database, emailSettings: settings() });
  try {
    await runOnSchedule();

    expect(receivers()).toEqual([["admin@example.test"]]);
  } finally {
    await app.stop();
  }
}, 120_000);

test("Cloudflare starts the scheduled run every 10 minutes", () => {
  expect(readFileSync("wrangler.jsonc", "utf8")).toMatch(
    /^ {2}"triggers": \{ "crons": \["\*\/10 \* \* \* \*"\] \},$/m,
  );
});
