import {
  createContext,
  data,
  type MiddlewareFunction,
  redirect,
  type RouterContextProvider,
} from "react-router";

import { isEmailAddress } from "../domain/email-address";
import { hasAccounts } from "./accounts-setting.server";
import { renew, type Tokens } from "./sign-in-service.server";

/**
 * With this start, the browser accepts the cookie only from this exact site and
 * over an encrypted connection.
 */
const COOKIE = "__Host-organiser";
const ATTRIBUTES = "HttpOnly; Secure; SameSite=Lax";
const MAX_AGE = 30 * 24 * 60 * 60;
/** A token that ends sooner than this is renewed first. */
const MIN_LIFETIME_MS = 30_000;

/** A signed-in organiser. Only the database can tell whether that is still so. */
export type Organiser = Tokens & { email: string };

/** Who is signed in during one request. A change also changes the cookie. */
type Session = {
  organiser: Organiser | null;
  /** There is a session, but the service can't be reached to renew it. */
  isUnclear: boolean;
  start(tokens: Tokens): void;
  end(): void;
};

export const organiserSession = createContext<Session>();

/**
 * Finds out who is signed in, for the page's loader and action, and renews the
 * session if needed. What such a page answers is never stored.
 */
export const withOrganiser: MiddlewareFunction<Response> = async (
  { request, context },
  next,
) => {
  let cookie: string | null = null;
  const session: Session = {
    organiser: null,
    isUnclear: false,
    start(tokens) {
      session.organiser = toOrganiser(tokens);
      cookie = `${COOKIE}=${encode(tokens)}; Path=/; Max-Age=${MAX_AGE}; ${ATTRIBUTES}`;
    },
    end() {
      session.organiser = null;
      cookie = `${COOKIE}=; Path=/; Max-Age=0; ${ATTRIBUTES}`;
    },
  };
  context.set(organiserSession, session);
  if (!hasAccounts()) return next();

  const value = readCookie(request);
  if (value !== null) {
    const tokens = decode(value);
    const organiser = tokens && toOrganiser(tokens);
    if (!organiser) session.end();
    else if (lifetime(organiser) >= MIN_LIFETIME_MS) {
      session.organiser = organiser;
    } else {
      const renewed = await renew(request, organiser.refreshToken);
      if (renewed === "ended") session.end();
      else if (renewed === "failed") session.isUnclear = true;
      else session.start(renewed);
    }
  }

  const response = await next();
  response.headers.set("Cache-Control", "no-store");
  if (cookie) response.headers.append("Set-Cookie", cookie);
  return response;
};

/** For the pages of an organiser. Anybody else is led to signing in. */
export function requireOrganiser(context: Readonly<RouterContextProvider>) {
  const session = context.get(organiserSession);
  const { organiser, isUnclear } = session;
  if (isUnclear) throw data(null, { status: 503 });
  if (!organiser) throw redirect("/sign-in");
  return { organiser, session };
}

function readCookie(request: Request): string | null {
  for (const pair of (request.headers.get("Cookie") ?? "").split(";")) {
    const [name, value = ""] = pair.trim().split("=");
    if (name === COOKIE) return value;
  }
  return null;
}

function encode({ accessToken, refreshToken }: Tokens): string {
  // Tokens are ASCII.
  return btoa(JSON.stringify([accessToken, refreshToken]))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

/** Reads a part in base64url as JSON. Null if it isn't that. */
function parseEncoded(text: string): unknown {
  try {
    return JSON.parse(atob(text.replaceAll("-", "+").replaceAll("_", "/")));
  } catch {
    return null;
  }
}

function decode(value: string): Tokens | null {
  const tokens = parseEncoded(value);
  if (!Array.isArray(tokens)) return null;
  const [accessToken, refreshToken] = tokens as unknown[];
  return typeof accessToken === "string" && typeof refreshToken === "string"
    ? { accessToken, refreshToken }
    : null;
}

/**
 * What a token says about itself. Its signature isn't checked here: whoever
 * changes their own cookie sees another address, but the database, which checks
 * it, gives nothing.
 */
function claimsOf(accessToken: string) {
  const claims = parseEncoded(accessToken.split(".")[1] ?? "");
  return (claims ?? {}) as { email?: unknown; exp?: unknown };
}

function toOrganiser(tokens: Tokens): Organiser | null {
  const { email } = claimsOf(tokens.accessToken);
  return typeof email === "string" && isEmailAddress(email)
    ? { ...tokens, email }
    : null;
}

function lifetime({ accessToken }: Tokens): number {
  const { exp } = claimsOf(accessToken);
  return typeof exp === "number" ? exp * 1000 - Date.now() : 0;
}
