import { expect, test } from "vitest";

import routes from "../app/routes";

// Collecting starts only in the pipeline. A new address belongs in this list
// only if a visitor may open it.
test("the site has only the known addresses, and none starts a collection", () => {
  // The home page has no path of its own.
  expect(routes.map(({ path }) => path ?? "/")).toEqual([
    "/",
    // These two are only for the admin.
    "admin",
    "admin/events/:eventId",
    "count-click",
    "delete-account",
    "delete-account/done",
    "events/:eventId",
    "events/:eventId/calendar.ics",
    "events/:eventId/report",
    "events/:eventId/report/sent",
    "health",
    "my-events",
    "my-events/:eventId",
    "my-events/:eventId/change",
    "privacy",
    // Opens only with the code from the email to the admin.
    "review-event/:eventId",
    "robots.txt",
    "sign-in",
    "sign-out",
    "sitemap.xml",
    "submit-event",
    "submit-event/sent",
    "terms",
    "upcoming-events",
  ]);
  expect(routes.filter(({ children }) => children)).toEqual([]);
});
