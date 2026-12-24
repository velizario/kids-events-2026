import type { EventRow, ReviewRow } from "./stand-in-database";

/** What the database function `admin_event` returns. */
export type AdminEventRow = EventRow & {
  state: string;
  is_published: boolean;
  can_show: boolean;
  source: string | null;
  contact_email: string | null;
  is_sender_blocked: boolean;
};

type SourceRow = {
  name: string;
  is_enabled: boolean;
  has_permission: boolean;
  last_success_at: string | null;
};

type ReportRow = {
  id: string;
  event_id: string;
  title: string;
  kind: string;
  message: string | null;
  reported_at: string;
};
const NOTHING = { visit: 0, view: 0, click: 0 };

/** The part of the stand-in database that only the admin may ask. */
export function standInAdmin(reviews: ReviewRow[]) {
  const admin = {
    email: "admin@example.test",
    /** The events that the admin finds, whatever their state. */
    events: [] as AdminEventRow[],
    sources: [] as SourceRow[],
    /** The source whose events aren't public. */
    offSource: "sofia-opera",
    blocked: [] as { email: string; blocked_at: string }[],
    reports: [] as ReportRow[],
    counts: { week: NOTHING, month: NOTHING },
    reset() {
      admin.events.length = 0;
      admin.sources.length = 0;
      admin.blocked.length = 0;
      admin.reports.length = 0;
      admin.counts = { week: NOTHING, month: NOTHING };
    },
  };
  const eventOf = (id: unknown) =>
    admin.events.find(({ event_id }) => event_id === id);

  const functions: Record<
    string,
    (asked: Record<string, unknown>) => unknown
  > = {
    admin_overview: () => ({
      waiting: reviews
        .filter((one) => !one.decision && !one.is_published && !one.is_over)
        .map(({ event_id, title, performances, changes }) => ({
          event_id,
          title,
          is_change: Boolean(changes),
          starts_at: performances[0].starts_at,
        })),
      sources: admin.sources,
      blocked: admin.blocked,
    }),
    admin_site_use: () => ({ reports: admin.reports, counts: admin.counts }),
    admin_close_report: ({ report_id }) => {
      const at = admin.reports.findIndex(({ id }) => id === report_id);
      if (at >= 0) admin.reports.splice(at, 1);
      return "done";
    },
    admin_find_events: ({ wanted }) =>
      admin.events
        .filter(({ title }) => title.includes(String(wanted)))
        .slice(0, 21)
        .map(({ event_id, title, state, performances }) => ({
          event_id,
          title,
          state,
          starts_at: performances[0]?.starts_at ?? null,
        })),
    admin_event: ({ wanted_id }) => eventOf(wanted_id) ?? null,
    admin_show_event: ({ wanted_id, is_shown }) => {
      const event = eventOf(wanted_id);
      if (!event) return "not_found";
      if (is_shown && ["waiting", "refused"].includes(event.state)) {
        return event.state;
      }
      event.is_published = is_shown === true;
      event.can_show = !is_shown;
      if (is_shown && event.source === admin.offSource) {
        event.state = "sourceOff";
        return "source_off";
      }
      event.state = is_shown ? "published" : "hidden";
      return "done";
    },
    admin_block_sender: ({ wanted_id, hide_events }) => {
      const sender = eventOf(wanted_id)?.contact_email;
      if (!sender) return "no_sender";
      if (sender === admin.email) return "own_address";
      admin.blocked.push({
        email: sender,
        blocked_at: new Date().toISOString(),
      });
      for (const event of admin.events) {
        if (event.contact_email !== sender) continue;
        event.is_sender_blocked = true;
        if (event.state === "waiting") event.state = "refused";
        if (hide_events && event.is_published) {
          event.is_published = false;
          event.can_show = true;
          event.state = "hidden";
        }
      }
      return "done";
    },
    admin_unblock_sender: ({ blocked_email }) => {
      const at = admin.blocked.findIndex(({ email }) => email === blocked_email);
      if (at >= 0) admin.blocked.splice(at, 1);
      return "done";
    },
    admin_switch_source: ({ source, is_on }) => {
      const row = admin.sources.find(({ name }) => name === source);
      if (!row) return "not_found";
      if (is_on && !row.has_permission) return "no_permission";
      row.is_enabled = is_on === true;
      return "done";
    },
  };
  return { admin, functions };
}
