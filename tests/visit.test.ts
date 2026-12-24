import { expect, test } from "vitest";

import { countedKinds, isFromBrowser } from "../app/domain/visit";

const PHONE =
  "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const SITE = "https://site.example";
const EVENT = "/events/5eed0000-0000-4000-8000-000000000001";

function kinds(
  path: string,
  headers: Record<string, string> = {},
  { status = 200, method = "GET" } = {},
) {
  const request = new Request(`${SITE}${path}`, {
    method,
    headers: { "User-Agent": PHONE, ...headers },
  });
  return countedKinds(request, status);
}

test("Parent opens an event: a visit from outside, then only views", () => {
  const outside = { "Sec-Fetch-Site": "cross-site" };
  const inside = { "Sec-Fetch-Site": "same-origin" };
  expect(kinds("/", outside)).toEqual(["visit", "view"]);
  expect(kinds("/?age=4", { "Sec-Fetch-Site": "none" })).toEqual([
    "visit",
    "view",
  ]);
  expect(kinds(EVENT, inside)).toEqual(["view"]);
  // The site opens it in place.
  expect(kinds(`${EVENT}.data`, inside)).toEqual(["view"]);
  // Another page as the first one.
  expect(kinds("/submit-event", outside)).toEqual(["visit"]);
  expect(kinds("/submit-event", inside)).toEqual([]);
});

test("a browser that doesn't say where it comes from", () => {
  expect(kinds(EVENT)).toEqual(["visit", "view"]);
  expect(kinds(EVENT, { Referer: "https://search.example/" })).toEqual([
    "visit",
    "view",
  ]);
  expect(kinds(EVENT, { Referer: `${SITE}/` })).toEqual(["view"]);
});

test.each([
  ["a robot with a browser's name", { "User-Agent": `${PHONE} (compatible; Googlebot/2.1; +http://www.google.com/bot.html)` }],
  ["a link preview", { "User-Agent": "facebookexternalhit/1.1" }],
  ["a program", { "User-Agent": "node" }],
  ["a page loaded in advance", { "Sec-Purpose": "prefetch;prerender" }],
  ["an older way to load in advance", { Purpose: "prefetch" }],
] as [string, Record<string, string>][])("%s isn't counted", (_, headers) => {
  expect(kinds("/", headers)).toEqual([]);
});

test("errors, forms, data and private pages aren't counted", () => {
  expect(kinds(EVENT, {}, { status: 404 })).toEqual([]);
  expect(kinds("/submit-event", {}, { method: "POST" })).toEqual([]);
  expect(kinds("/", {}, { method: "HEAD" })).toEqual([]);
  for (const path of [
    "/_root.data",
    "/upcoming-events",
    "/admin",
    `${EVENT}/calendar.ics`,
    `/review-event/${EVENT.slice(8)}?code=x`,
    "/health",
  ]) {
    expect(kinds(path), path).toEqual([]);
  }
});

test("who counts as a browser", () => {
  expect(isFromBrowser(new Headers({ "User-Agent": PHONE }))).toBe(true);
  expect(isFromBrowser(new Headers())).toBe(false);
});
