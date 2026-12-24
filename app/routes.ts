import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("admin", "routes/admin.tsx"),
  route("admin/events/:eventId", "routes/admin-event.tsx"),
  route("delete-account", "routes/delete-account.tsx"),
  route("delete-account/done", "routes/account-deleted.tsx"),
  route("events/:eventId", "routes/event.tsx"),
  route("events/:eventId/calendar.ics", "routes/event-calendar.ts"),
  route("health", "routes/health.ts"),
  route("my-events", "routes/my-events.tsx"),
  route("privacy", "routes/privacy.tsx"),
  route("review-event/:eventId", "routes/review-event.tsx"),
  route("robots.txt", "routes/robots.ts"),
  route("sign-in", "routes/sign-in.tsx"),
  route("sign-out", "routes/sign-out.ts"),
  route("sitemap.xml", "routes/sitemap.ts"),
  route("submit-event", "routes/submit-event.tsx"),
  route("submit-event/sent", "routes/event-sent.tsx"),
  route("upcoming-events", "routes/upcoming-events.ts"),
] satisfies RouteConfig;
