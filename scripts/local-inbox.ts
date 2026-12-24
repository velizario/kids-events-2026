// Shows the emails that the site sends while it is developed, instead of
// sending them. It takes the requests that are meant for Resend. Emails are only
// in memory, and only the development server has this inbox.
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";

/** As in .env.example. A real key is refused, so it isn't used by mistake. */
export const LOCAL_API_KEY = "re_local_only_not_a_real_key";

const MAX_EMAILS = 100;

const THIS_MACHINE = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];

type StoredEmail = {
  id: string;
  idempotencyKey: string | undefined;
  receivedAt: Date;
  from: string;
  to: string;
  replyTo: string;
  subject: string;
  text: string;
  html: string;
};

export function localInbox(): Plugin {
  return {
    name: "local-inbox",
    apply: "serve",
    configureServer(server) {
      const answer = answerInbox();
      server.middlewares.use("/__inbox", (request, response, next) => {
        answer(request, response).catch(next);
      });
    },
  };
}

/** Answers the requests to an inbox of its own, by the path below it. */
export function answerInbox() {
  const emails: StoredEmail[] = [];

  return async (request: IncomingMessage, response: ServerResponse) => {
    const answer = (status: number, type: string, body: string) => {
      response.writeHead(status, {
        "Content-Type": `${type}; charset=utf-8`,
        "Cache-Control": "no-store",
        // Beside the sandbox of an email's frame, which its new tabs leave.
        "Content-Security-Policy": "script-src 'none'",
      });
      response.end(body);
    };
    const json = (status: number, body: Record<string, string>) =>
      answer(status, "application/json", JSON.stringify(body));

    if (!THIS_MACHINE.includes(request.socket.remoteAddress ?? "")) {
      return json(403, { message: "Only for this machine" });
    }
    const call = `${request.method} ${request.url?.replace(/\?.*/, "")}`;
    if (call === "GET /") return answer(200, "text/html", pageOf(emails));
    if (call !== "POST /emails") return json(404, { message: "Not found" });

    if (request.headers.authorization !== `Bearer ${LOCAL_API_KEY}`) {
      return json(401, { message: "The API key isn't the local one" });
    }
    const email = readEmail(await readText(request));
    if (!email) {
      return json(422, { message: "from, to and subject are needed" });
    }
    const idempotencyKey = request.headers["idempotency-key"]?.toString();
    const earlier = emails.find(
      (other) =>
        idempotencyKey !== undefined && other.idempotencyKey === idempotencyKey,
    );
    if (earlier) return json(200, { id: earlier.id });

    const id = randomUUID();
    emails.unshift({ ...email, id, idempotencyKey, receivedAt: new Date() });
    emails.splice(MAX_EMAILS);
    return json(200, { id });
  };
}

async function readText(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

/** What the page shows of a request, or null if Resend would refuse it. */
function readEmail(body: string) {
  let sent: Record<string, unknown>;
  try {
    sent = Object(JSON.parse(body));
  } catch {
    return null;
  }
  const text = (name: string) =>
    [sent[name]]
      .flat()
      .filter((value) => typeof value === "string")
      .join(", ");
  const email = {
    from: text("from"),
    to: text("to"),
    replyTo: text("reply_to"),
    subject: text("subject"),
    text: text("text"),
    html: text("html"),
  };
  return email.from && email.to && email.subject ? email : null;
}

function escape(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function pageOf(emails: StoredEmail[]): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Local inbox</title>
<style>
body { margin: 0 auto; padding: 16px; max-width: 720px; font-family: sans-serif; overflow-wrap: anywhere }
details { margin: 8px 0; padding: 8px; border: 1px solid #999 }
summary { cursor: pointer; font-weight: bold }
iframe { width: 100%; height: 480px; border: 1px solid #999 }
pre { white-space: pre-wrap }
</style>
</head>
<body>
<h1>Local inbox</h1>
<p>Emails that the site sent since the development server started. Nobody else gets them. Reload to see new ones.</p>
${emails.map(entryOf).join("\n") || "<p>No emails yet.</p>"}
</body>
</html>
`;
}

function entryOf(email: StoredEmail): string {
  // Links open in a new tab. Without `allow-scripts` nothing in it can run.
  const frame = `<base target="_blank">${email.html}`;
  return `<details>
<summary>${escape(email.subject)}</summary>
<dl>
<dt>From</dt><dd>${escape(email.from)}</dd>
<dt>To</dt><dd>${escape(email.to)}</dd>
<dt>Reply to</dt><dd>${escape(email.replyTo || "–")}</dd>
<dt>Received</dt><dd><time>${email.receivedAt.toISOString()}</time></dd>
</dl>
<iframe title="HTML" sandbox="allow-popups allow-popups-to-escape-sandbox" srcdoc="${escape(frame)}"></iframe>
<h2>Plain text</h2>
<pre>${escape(email.text)}</pre>
</details>`;
}
