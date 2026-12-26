import { createRequestHandler } from "react-router";

import { mayBeListed } from "../app/domain/listing";
import { secureAddress } from "../app/domain/secure-address";
import { countedKinds } from "../app/domain/visit";
import { countAfterAnswer } from "../app/lib/count-visits.server";
import { isListed } from "../app/lib/listed-setting.server";
import { sendAllDueEmails } from "../app/lib/send-emails.server";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

// Until the launch this goes for the whole site, and then for its private pages.
// Cloudflare serves the built files without running this code.
const NOT_LISTED = "noindex, nofollow";

/** For a year. Browsers ignore it in an answer without encryption. */
const ONLY_HTTPS = "max-age=31536000";

/**
 * For every answer: no site may show it in a frame, where a visitor could press
 * a button without knowing it, and browsers don't guess its type. This is the
 * one place for the policy: it replaces one that a route sets.
 */
const PROTECTION = {
  "Content-Security-Policy": "frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
};

/**
 * What a page tells about its address in the `Referer` of its requests: all of
 * it to this site, and to others nothing, or the site's name after the launch. The address for deciding on an event holds
 * a secret code, and Cloudflare's logs can hold `Referer`. So that page tells
 * only the site's origin, to other sites too: its links to them need
 * `noreferrer`. Not `no-referrer` here, because its forms would then send
 * `Origin: null`, and a decision would be refused.
 */
function referrerPolicy(request: Request): string {
  // As the router reads it: capitals are like small letters, and `%72` is `r`.
  const isReview = /^\/review-event\//i.test(decoded(request.url));
  if (isReview) return "strict-origin";
  return isListed() ? "strict-origin-when-cross-origin" : "same-origin";
}

/** The path of an address. One that can't be decoded stays as it is. */
function decoded(address: string): string {
  const { pathname } = new URL(address);
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

export default {
  async fetch(request) {
    const secure = secureAddress(request.url);
    if (secure) {
      return new Response(null, {
        status: 308,
        headers: {
          Location: secure,
          "X-Robots-Tag": NOT_LISTED,
          ...PROTECTION,
        },
      });
    }
    const response = await requestHandler(request);
    countAfterAnswer(request, countedKinds(request, response.status));
    const headers = new Headers(response.headers);
    if (!isListed() || !mayBeListed(request, response.status)) {
      headers.set("X-Robots-Tag", NOT_LISTED);
    }
    headers.set("Referrer-Policy", referrerPolicy(request));
    headers.set("Strict-Transport-Security", ONLY_HTTPS);
    for (const [name, value] of Object.entries(PROTECTION)) {
      headers.set(name, value);
    }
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
