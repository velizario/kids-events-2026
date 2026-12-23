import { createRequestHandler } from "react-router";

import { sendDueEmails } from "../app/lib/send-emails.server";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

// The trial site stays out of search engines, and other sites don't learn its
// address. Cloudflare serves the built files without running this code.
const TRIAL_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "same-origin",
};

export default {
  async fetch(request) {
    const response = await requestHandler(request);
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(TRIAL_HEADERS)) {
      headers.set(name, value);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },

  /** Sends the emails that couldn't be sent at once. */
  async scheduled() {
    await sendDueEmails();
  },
} satisfies ExportedHandler<Env>;
