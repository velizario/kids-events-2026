import { randomUUID } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type RequestListener,
} from "node:http";
import type { AddressInfo } from "node:net";

import { standInAccounts } from "./stand-in-accounts";
import { standInAdmin } from "./stand-in-admin";

/** A row as the database function `upcoming_event_cards` returns it. */
export type CardRow = {
  event_id: string;
  day: string;
  title: string;
  category: string;
  area: string | null;
  age_min: number | null;
  age_max: number | null;
  price_min: number | null;
  price_max: number | null;
  performances: { starts_at: string; ends_at: string | null }[];
  /** Only a test about filters needs to say it. */
  is_match?: boolean;
  /** Only a test about old checks needs to say it. */
  unchecked_since?: string | null;
};

/** A row as the database function `event_details` returns it. */
export type EventRow = Omit<CardRow, "day" | "is_match"> & {
  description: string | null;
  venue: string | null;
  address: string | null;
  organiser: string | null;
  organiser_url: string | null;
  last_performance: CardRow["performances"][number] | null;
  /** Only a test about cancelling needs to say it. */
  is_cancelled?: boolean;
  checked_at: string | null;
};

/** What the database function `submission_for_review` returns. */
export type ReviewRow = EventRow & {
  contact_email: string;
  decision: "approved" | "refused" | "withdrawn" | null;
  refusal_reason: string | null;
  is_over: boolean;
  is_published: boolean;
  /** Only a change has it: the public event that it changes. */
  changes?: (EventRow & { is_published: boolean }) | null;
};

/** What the database function `take_due_emails` gives, but for the attempt. */
type DueEmail = {
  id: string;
  event_id: string;
  /** Only a test about changes needs to say it. */
  is_change?: boolean;
} & (
  | { kind: "review"; event: EventRow & { changes?: EventRow | null } }
  | {
      kind: "approved" | "refused";
      title: string;
      refusal_reason: string | null;
      to: string;
    }
);

/** What `take_due_alerts` gives, but for the attempt. */
type DueAlert = {
  id: string;
  kind: "quiet" | "hidden";
  source: string;
  last_success_at: string;
};

/** What `take_due_reports` gives, but for the attempt. */
type DueReport = {
  id: string;
  kind: "report";
  problem: string;
  message: string | null;
  event_id: string;
  title: string;
  organiser_url: string | null;
};

type Stored<Due> = {
  due: Due;
  /** Whether the pause before the next try is over. */
  isDue: boolean;
  attempts: number;
  isSent: boolean;
  problem: string | null;
};
type StoredEmail = Stored<DueEmail>;
type StoredAlert = Stored<DueAlert>;
type StoredReport = Stored<DueReport>;

/** Something to send, before the first try. */
const unsent = <Due>(due: Due): Stored<Due> => ({
  due,
  isDue: true,
  attempts: 0,
  isSent: false,
  problem: null,
});

/** Gives what is due, at most 10. A test ends the pauses between tries. */
function takeDue<Due>(stored: Stored<Due>[]) {
  return stored
    .filter((one) => one.isDue && !one.isSent)
    .slice(0, 10)
    .map((one) => {
      one.isDue = false;
      one.attempts += 1;
      return { ...one.due, attempt: one.attempts };
    });
}

function recordResult<Due extends { id: string }>(
  stored: Stored<Due>[],
  { id, was_sent, problem }: Record<string, unknown>,
) {
  const one = stored.find(({ due }) => due.id === id);
  // A run can go on after the test that started it.
  if (!one) return null;
  one.isSent = one.isSent || was_sent === true;
  one.problem = one.isSent ? null : String(problem);
  return null;
}

type Call = { path: string; body: Record<string, unknown> };

/**
 * A small stand-in for the database on this machine. It has no events until a
 * test says otherwise, and remembers what the app asked for.
 */
export async function startStandInDatabase() {
  const calls: Call[] = [];
  let cards: CardRow[] = [];
  let events: EventRow[] = [];
  const submissions: string[] = [];
  const reviews: ReviewRow[] = [];
  const emails: StoredEmail[] = [];
  const addEmail = (due: DueEmail) => {
    emails.push(unsent(due));
  };
  const alerts: StoredAlert[] = [];
  const reports: StoredReport[] = [];
  /** While set, what a report is answered with. */
  let reportAnswer: string | null = null;
  /** While set, what a change is answered with. */
  let changeAnswer: string | null = null;
  /** Each kind of visit that was counted, in this order. */
  const counted: string[] = [];
  /** The function that doesn't work. */
  let failing: string | null = null;
  const accounts = standInAccounts();
  const { admin, functions: forAdmin } = standInAdmin(reviews);

  /** Only for an organiser who is signed in; each gets the address, too. */
  const forOrganisers = [
    "my_events",
    "my_event",
    "manage_my_event",
    "change_my_event",
    "delete_my_account",
    "is_admin",
    ...Object.keys(forAdmin),
  ];
  const sentFrom = (organiser: string) =>
    reviews.filter(
      ({ contact_email }) => contact_email.toLowerCase() === organiser,
    );
  /** Without changes and what was withdrawn. */
  const ownEvents = (organiser: string) =>
    sentFrom(organiser).filter(
      ({ changes, decision }) => !changes && decision !== "withdrawn",
    );
  const ownEvent = (organiser: string, id: unknown) =>
    ownEvents(organiser).find(({ event_id }) => event_id === id);
  const lastChange = ({ event_id }: ReviewRow) => {
    const last = [...reviews].reverse().find(
      ({ changes, decision }) =>
        changes?.event_id === event_id && decision !== "withdrawn",
    );
    return {
      change_state:
        !last || last.decision === "approved"
          ? null
          : (last.decision ?? "waiting"),
      change_refusal_reason: last?.refusal_reason ?? null,
    };
  };
  const store = (details: SentDetails, changes: ReviewRow | null) => {
    const id = randomUUID();
    const event = sentEvent(id, details);
    addEmail({
      id: randomUUID(),
      kind: "review",
      event_id: id,
      event: { ...event, changes },
      is_change: changes !== null,
    });
    reviews.push({
      ...event,
      contact_email: details.contact_email,
      decision: null,
      refusal_reason: null,
      is_over: false,
      is_published: false,
      changes,
    });
    return "stored";
  };

  /** What each database function returns for what it was asked. */
  const functions: Partial<
    Record<string, (asked: Call["body"], organiser: string) => unknown>
  > = {
    // Cuts the rows as the real function does.
    upcoming_event_cards: (asked) => {
      const { page_offset, page_size } = asked as {
        page_offset: number;
        page_size: number;
      };
      return cards.slice(page_offset, page_offset + page_size);
    },
    event_details: ({ wanted_id }) =>
      events.filter((event) => event.event_id === wanted_id),
    upcoming_event_ids: () => [
      ...new Set(cards.map(({ event_id }) => event_id)),
    ],
    health_check: () => true,
    // Knows only an exact repeat, and has no limit.
    submit_event: ({ submission }) => {
      const sent = JSON.stringify(submission);
      if (submissions.includes(sent)) return "repeated";
      submissions.push(sent);
      return store(submission as SentDetails, null);
    },
    submission_for_review: ({ wanted_id }) => {
      const review = reviews.find(({ event_id }) => event_id === wanted_id);
      return review ? { ...review, changes: review.changes ?? null } : null;
    },
    // The first decision stands, and adds an email to the sender.
    decide_submission: ({ wanted_id, verdict, reason }) => {
      const review = reviews.find(({ event_id }) => event_id === wanted_id);
      if (!review) return "not_found";
      if (review.decision) return `already_${review.decision}`;
      if (verdict === "approved" && review.is_over) return "over";

      review.decision = verdict as "approved" | "refused";
      review.refusal_reason = (reason as string) || null;
      const changed = reviews.find(
        ({ event_id }) => event_id === review.changes?.event_id,
      );
      if (verdict === "approved" && changed) {
        const { title, performances, last_performance } = review;
        Object.assign(changed, { title, performances, last_performance });
      }
      review.is_published = verdict === "approved" && !changed;
      if (review.is_published) events = [...events, review];
      addEmail({
        id: randomUUID(),
        event_id: changed?.event_id ?? review.event_id,
        is_change: changed !== undefined,
        kind: review.decision,
        title: review.title,
        refusal_reason: review.refusal_reason,
        to: review.contact_email,
      });
      return "decided";
    },
    my_events: (_asked, organiser) =>
      ownEvents(organiser).map((review) => ({
        event_id: review.event_id,
        title: review.title,
        category: review.category,
        state: stateOf(review),
        refusal_reason: review.refusal_reason,
        starts_at: review.performances[0].starts_at,
        ...lastChange(review),
      })),
    my_event: ({ wanted_id }, organiser) => {
      const event = ownEvent(organiser, wanted_id);
      if (!event) return null;
      const { refusal_reason } = event;
      return {
        event,
        state: stateOf(event),
        refusal_reason,
        ...lastChange(event),
      };
    },
    manage_my_event: ({ wanted_id, step }, organiser) => {
      const event = ownEvent(organiser, wanted_id);
      if (!event) return "not_found";
      if (step === "withdraw") {
        const waiting = reviews.find(
          (one) =>
            (one === event || one.changes?.event_id === wanted_id) &&
            !one.decision &&
            !one.is_published,
        );
        if (!waiting) return "not_possible";
        waiting.decision = "withdrawn";
        return "done";
      }
      const isCancelled = step === "cancel";
      if (!["published", "cancelled"].includes(stateOf(event))) {
        return "not_possible";
      }
      event.is_cancelled = isCancelled;
      return "done";
    },
    change_my_event: ({ wanted_id, submission }, organiser) => {
      const event = ownEvent(organiser, wanted_id);
      if (!event) return "not_found";
      if (stateOf(event) !== "published") return "not_possible";
      if (lastChange(event).change_state === "waiting") return "change_waits";
      return (
        changeAnswer ??
        store(
          { ...(submission as SentDetails), contact_email: organiser },
          event,
        )
      );
    },
    // What is published stays, without a sender.
    delete_my_account: (_asked, organiser) => {
      for (const review of sentFrom(organiser)) {
        reviews.splice(reviews.indexOf(review), 1);
      }
      accounts.endAll();
      return null;
    },
    is_admin: (_asked, organiser) => organiser === admin.email,
    ...forAdmin,
    take_due_emails: () => takeDue(emails),
    record_email_result: ({ email_id, ...result }) =>
      recordResult(emails, { id: email_id, ...result }),
    // Without the limits of the real function.
    report_event: ({ wanted_id, kind, message }) => {
      if (reportAnswer) return reportAnswer;
      const event = events.find(({ event_id }) => event_id === wanted_id);
      if (!event) return "not_found";
      reports.push(
        unsent({
          id: randomUUID(),
          kind: "report",
          problem: String(kind),
          message: message as string | null,
          event_id: event.event_id,
          title: event.title,
          organiser_url: event.organiser_url,
        }),
      );
      return "stored";
    },
    take_due_reports: () => takeDue(reports),
    record_report_result: ({ report_id, ...result }) =>
      recordResult(reports, { id: report_id, ...result }),
    count_visits: ({ kinds }) => {
      counted.push(...(kinds as string[]));
      return null;
    },
    quiet_sources: () => [],
    take_due_alerts: () => takeDue(alerts),
    record_alert_result: ({ alert_id, ...result }) =>
      recordResult(alerts, { id: alert_id, ...result }),
  };
  const answerByFunction: RequestListener = (request, response) => {
    const { path, body } = calls.at(-1)!;
    if (path.startsWith("/auth/v1/")) {
      const { status, body: said } = accounts.answer(path, body, request);
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(said === null ? undefined : JSON.stringify(said));
      return;
    }
    const name = path.replace("/rest/v1/rpc/", "");
    const run = functions[name];
    const organiser = accounts.emailOf(request);
    response.setHeader("Content-Type", "application/json");
    if (forOrganisers.includes(name) && organiser === null) {
      response.statusCode = 403;
      response.end(JSON.stringify({ code: "42501", message: "Refused" }));
      return;
    }
    if (name === failing) {
      response.statusCode = 500;
      response.end(JSON.stringify({ code: "XX000", message: "Broken" }));
      return;
    }
    if (name in forAdmin && organiser !== admin.email) {
      response.statusCode = 400;
      response.end(JSON.stringify({ code: "KE003", message: "Refused" }));
      return;
    }
    response.statusCode = run ? 200 : 404;
    response.end(JSON.stringify(run ? run(body, organiser ?? "") : {}));
  };
  let answer = answerByFunction;

  const server = createServer(async (request, response) => {
    calls.push({ path: request.url ?? "", body: await readJson(request) });
    answer(request, response);
  });
  const listen = (port: number) =>
    new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "127.0.0.1", () => {
        server.off("error", reject);
        resolve();
      });
    });
  const stop = () =>
    new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });

  await listen(0);
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    calls,
    /** Signs organisers in. */
    accounts,
    /** What the admin sees and changes. */
    admin,
    /** The events that visitors sent, each once and as JSON. */
    submissions,
    /** What the admin sees of each sent event. Sending an event adds one. */
    reviews,
    /** The emails that are due or sent. Sending an event adds one. */
    emails,
    addEmail,
    /** The emails about quiet sources that are due or sent. */
    alerts,
    addAlert(due: DueAlert) {
      alerts.push(unsent(due));
    },
    /** What visitors reported, with the emails about it. */
    reports,
    answerReportsWith(answer: string | null) {
      reportAnswer = answer;
    },
    answerChangesWith(answer: string | null) {
      changeAnswer = answer;
    },
    counted,
    failFunction(name: string | null) {
      failing = name;
    },
    /** Ends the pause before the next try of every email. */
    endPauses() {
      for (const one of [...emails, ...alerts, ...reports]) one.isDue = true;
    },
    /** Sets the cards of the event list. */
    answerWithRows(rows: CardRow[]) {
      cards = rows;
      answer = answerByFunction;
    },
    /** Sets the events that have a page. */
    answerWithEvents(rows: EventRow[]) {
      events = rows;
      answer = answerByFunction;
    },
    /** Answers every call this way, whatever its function. */
    answerWith(listener: RequestListener) {
      answer = listener;
    },
    /** Closes the port while `action` runs, so the database can't be reached. */
    async whileUnreachable<T>(action: () => Promise<T>): Promise<T> {
      await stop();
      try {
        return await action();
      } finally {
        await listen(port);
      }
    },
    stop,
  };
}

/** As `my_events()` tells it. */
function stateOf(review: ReviewRow): string {
  const { decision, is_over, is_published, is_cancelled } = review;
  if (decision === "refused") return "refused";
  if (is_over) return "over";
  if (is_published) return is_cancelled ? "cancelled" : "published";
  return decision === "approved" ? "hidden" : "waiting";
}

type SentDetails = Omit<EventRow, "event_id" | "last_performance"> & {
  contact_email: string;
};

/** A sent event as the admin's email gets it, without the sender's address. */
function sentEvent(id: string, details: SentDetails) {
  return {
    ...details,
    contact_email: undefined,
    event_id: id,
    last_performance: details.performances.at(-1) ?? null,
    checked_at: null,
  };
}

async function readJson(
  request: IncomingMessage,
): Promise<Record<string, unknown>> {
  let text = "";
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : {};
}
