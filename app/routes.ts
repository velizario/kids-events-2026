import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("events/:eventId", "routes/event.tsx"),
  route("health", "routes/health.ts"),
  route("upcoming-events", "routes/upcoming-events.ts"),
] satisfies RouteConfig;
