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
};

type Call = { path: string; body: Record<string, unknown> };

/**
 * A small stand-in for the database on this machine. It has no events until a
 * test says otherwise, and remembers what the app asked for.
 */
export async function startStandInDatabase() {
  const calls: Call[] = [];
  let answer: RequestListener;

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

  /** Cuts the rows as the real function does. */
  const answerWithRows = (rows: CardRow[]) => {
    answer = (_request, response) => {
      const { page_offset, page_size } = calls.at(-1)!.body as {
        page_offset: number;
        page_size: number;
      };
      response.setHeader("Content-Type", "application/json");
      response.end(
        JSON.stringify(rows.slice(page_offset, page_offset + page_size)),
      );
    };
  };

  answerWithRows([]);
  await listen(0);
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    calls,
    answerWithRows,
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
