import { createRequestHandler } from "react-router";

import { sendAllDueEmails } from "../app/lib/send-emails.server";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

// The trial site stays out of search engines. Cloudflare serves the built files
// without running this code.
const NOT_LISTED = "noindex, nofollow";

/**
 * What a page tells about its address in the `Referer` of its requests: all of
 * it to this site, nothing to others. The address for deciding on an event holds
 * a secret code, and Cloudflare's logs can hold `Referer`. So that page tells
 * only the site's origin, to other sites too: its links to them need
 * `noreferrer`. Not `no-referrer` here, because its forms would then send
 * `Origin: null`, and a decision would be refused.
 */
function referrerPolicy(request: Request): string {
  // The router doesn't tell capitals apart.
  const isReview = /^\/review-event\//i.test(new URL(request.url).pathname);
  return isReview ? "strict-origin" : "same-origin";
}

export default {
  async fetch(request) {
    const response = await requestHandler(request);
    const headers = new Headers(response.headers);
    headers.set("X-Robots-Tag", NOT_LISTED);
    headers.set("Referrer-Policy", referrerPolicy(request));
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },

  /** Sends the emails that couldn't be sent at once, and those to the admin. */
  async scheduled() {
    await sendAllDueEmails();
  },
} satisfies ExportedHandler<Env>;
