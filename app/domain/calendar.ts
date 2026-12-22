import type { EventPerformance } from "./event-card";
import type { EventDetails } from "./event-details";

/**
 * One performance as a calendar file (RFC 5545). It has an end only if the
 * performance has one: an unknown end is never guessed.
 */
export function calendarFile(
  event: Pick<EventDetails, "eventId" | "title" | "venue" | "address">,
  { startsAt, endsAt }: EventPerformance,
  {
    city,
    pageUrl,
    madeAt,
  }: { city: string; pageUrl: string; madeAt: Date },
): string {
  const start = utc(startsAt);
  // The city only helps to find an address; with a place alone it adds nothing.
  const location = [event.venue, event.address, event.address && city]
    .filter(Boolean)
    .join(", ");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//kids-events//BG",
    "BEGIN:VEVENT",
    // The same each time, so that a calendar recognises what it already has.
    `UID:${event.eventId}-${start}`,
    `DTSTAMP:${utc(madeAt.toISOString())}`,
    `DTSTART:${start}`,
    ...(endsAt === null ? [] : [`DTEND:${utc(endsAt)}`]),
    `SUMMARY:${escapeText(event.title)}`,
    ...(location === "" ? [] : [`LOCATION:${escapeText(location)}`]),
    `URL:${pageUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${fold(line)}\r\n`).join("");
}

/** An ISO 8601 moment as 20261226T083000Z. */
function utc(moment: string): string {
  return new Date(moment).toISOString().replace(/[-:]|\.\d{3}/g, "");
}

function escapeText(value: string): string {
  return value.replace(/[\\;,]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");
}

const encoder = new TextEncoder();

/** Lines of at most 75 bytes; each following one starts with a space. */
function fold(line: string): string {
  let folded = "";
  let size = 0;
  // By character, so that none is cut in two.
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (size + bytes > 75) {
      folded += "\r\n ";
      size = 1;
    }
    folded += character;
    size += bytes;
  }
  return folded;
}
