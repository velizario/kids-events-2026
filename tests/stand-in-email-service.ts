import {
  createServer,
  type IncomingHttpHeaders,
  type RequestListener,
} from "node:http";

import { safePort } from "./safe-port";

/** An email as the app hands it over. */
type SentEmail = {
  from: string;
  to: string[];
  reply_to?: string;
  subject: string;
  text: string;
  html: string;
};

type Request = { headers: IncomingHttpHeaders; email: SentEmail };

/**
 * A small stand-in for Resend on this machine. It remembers every request, and
 * accepts each email until a test says otherwise.
 */
export async function startStandInEmailService() {
  const requests: Request[] = [];
  const accept: RequestListener = (_request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ id: `accepted-${requests.length}` }));
  };
  let answer = accept;

  const server = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    requests.push({ headers: request.headers, email: JSON.parse(text) });
    answer(request, response);
  });
  const port = await safePort();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });

  return {
    url: `http://127.0.0.1:${port}/emails`,
    requests,
    accept() {
      answer = accept;
    },
    /** Answers every request this way, or never if the listener does nothing. */
    answerWith(listener: RequestListener) {
      answer = listener;
    },
    /** Refuses every email with this status, as when its limit is reached. */
    refuseWith(status: number) {
      answer = (_request, response) => {
        response.statusCode = status;
        response.setHeader("Content-Type", "application/json");
        // Such a text can hold an address.
        response.end(JSON.stringify({ message: "Refused: x@example.test" }));
      };
    },
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
