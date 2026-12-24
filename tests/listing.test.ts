import { expect, test } from "vitest";

import { mayBeListed } from "../app/domain/listing";

const EVENT = "/events/5eed0000-0000-4000-8000-000000000001";
const listed = (path: string, method = "GET", status = 200) =>
  mayBeListed({ url: `https://example.org${path}`, method }, status);

test.each([
  "/",
  "/?fbclid=abc",
  EVENT,
  `${EVENT}?utm_source=x`,
  "/privacy",
  "/submit-event",
  "/terms",
])("%s may be listed", (path) => {
  expect(listed(path)).toBe(true);
  expect(listed(path, "HEAD")).toBe(true);
});

test.each([
  // Filtered lists and later parts of the list.
  "/?age=4",
  "/?day=6&utm_source=x",
  "/?price=free",
  "/?page=2",
  "/admin",
  `/admin${EVENT}`,
  "/delete-account",
  `${EVENT}.data`,
  `${EVENT}/calendar.ics`,
  `${EVENT}/report`,
  "/events/x",
  "/health",
  "/my-events",
  `/review-event/${EVENT.slice(8)}?code=x`,
  "/sign-in",
  "/submit-event/sent",
  "/upcoming-events",
  "/no-such-page",
  "//",
])("%s must not be listed", (path) => {
  expect(listed(path)).toBe(false);
});

test("only a page that was found, and not the answer to a form", () => {
  for (const status of [404, 422, 500, 503]) {
    expect(listed("/", "GET", status)).toBe(false);
  }
  expect(listed("/submit-event", "POST")).toBe(false);
});
