import {
  createServer,
  type IncomingMessage,
  type RequestListener,
} from "node:http";
import type { AddressInfo } from "node:net";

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
};

/** A row as the database function `event_details` returns it. */
export type EventRow = Omit<CardRow, "day" | "is_match"> & {
  description: string | null;
  venue: string | null;
  address: string | null;
  organiser: string | null;
  organiser_url: string | null;
  last_performance: CardRow["performances"][number] | null;
  checked_at: string | null;
};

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

  /** What each database function returns for what it was asked. */
  const functions: Partial<
    Record<string, (asked: Call["body"]) => unknown>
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
    health_check: () => true,
    // Knows only an exact repeat, and has no limit.
    submit_event: ({ submission }) => {
      const sent = JSON.stringify(submission);
      if (submissions.includes(sent)) return "repeated";
      submissions.push(sent);
      return "stored";
    },
  };
  const answerByFunction: RequestListener = (_request, response) => {
    const { path, body } = calls.at(-1)!;
    const run = functions[path.replace("/rest/v1/rpc/", "")];
    response.statusCode = run ? 200 : 404;
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(run ? run(body) : {}));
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
    /** The events that visitors sent, each once and as JSON. */
    submissions,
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

async function readJson(
  request: IncomingMessage,
): Promise<Record<string, unknown>> {
  let text = "";
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : {};
}
