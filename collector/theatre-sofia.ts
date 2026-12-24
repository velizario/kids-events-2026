// Reads the pages of Theatre Sofia: its repertoire for children, and each show's
// page for the dates and the age. It takes facts only, no texts, prices or names,
// until the theatre allows more (docs/sources/sofia-theatre.md). A page in an
// unexpected form is an error.
import { type HTMLElement, parse } from "node-html-parser";

import {
  nameOf,
  OLDEST_AGE,
  only,
  quoted,
  textOf,
  timeOn,
  youngestAge,
} from "./page.ts";
import {
  type CollectedEvent,
  logSkipped,
  type Month,
  type Reading,
  type Skipped,
} from "./source.ts";

export const SITE = "https://sofiatheatre.eu";

const ORGANISER = "Театър „София“";
const ADDRESS = "бул. „Янко Сакъзов“ 23А";
/** The stages in the theatre's own building, as its pages write them. */
const STAGES = new Map([
  ["Театър София - Голяма сцена", "Голяма сцена"],
  ["Театър София - Камерна сцена", "Камерна сцена"],
]);

type Show = { id: string; title: string; url: string };
type Performance = { stage: string; startsAt: string };

export async function readEvents({
  read,
  months,
  startedAt,
  log,
}: Reading): Promise<CollectedEvent[]> {
  const shows = await read(`${SITE}/repertoires/kids`, readRepertoire);

  const skipped: Skipped[] = [];
  const events = new Map<string, CollectedEvent>();
  try {
    for (const { id, title, url } of shows) {
      const { age, performances } = await read(url, (html) =>
        readShow(html, months),
      );
      for (const { stage, startsAt } of performances) {
        // Both are Sofia times written the same way.
        if (startsAt <= startedAt) continue;
        if (age !== null && age > OLDEST_AGE) {
          skipped.push({ title, reason: `from age ${age}` });
          continue;
        }
        const name = STAGES.get(stage);
        if (!name) {
          skipped.push({ title, reason: "on another stage" });
          continue;
        }

        const key = `${id}/${name.toLowerCase()}`;
        const event = events.get(key);
        if (event) {
          event.performances.push(startsAt);
          continue;
        }
        events.set(key, {
          key,
          title,
          category: "theatre",
          area: null,
          age_min: age,
          description: null,
          venue: `${ORGANISER}, ${name}`,
          address: ADDRESS,
          organiser: ORGANISER,
          organiser_url: url,
          performances: [startsAt],
        });
      }
    }
  } finally {
    // Also when a page fails: it helps to find out why.
    logSkipped(skipped, log);
  }
  return [...events.values()].map((event) => ({
    ...event,
    performances: [...new Set(event.performances)].sort(),
  }));
}

/** The shows for children. The page has the whole programme too. */
function readRepertoire(html: string): Show[] {
  const where = "children's repertoire";
  const page = only(
    parse(html),
    ".kids-index-background-image",
    "pages for children",
    where,
  );

  const shows = new Map<string, Show>();
  for (const box of page.querySelectorAll(".box-mobile-repertoire")) {
    const title = textOf(only(box, "h5", "titles", where));
    const url = only(box, "a", "links", where).getAttribute("href") ?? "";
    const id = url.startsWith(`${SITE}/`)
      ? /^\/repertoires\/(\d+)\/[\w-]+$/.exec(url.slice(SITE.length))?.[1]
      : undefined;
    if (!id) throw new Error(`${where}: unexpected link ${quoted(url)}`);
    if (title === "") throw new Error(`${where}: no title for show ${id}`);
    shows.set(id, { id, title, url });
  }
  // The theatre always has some, so the page has probably changed.
  if (shows.size === 0) throw new Error(`${where}: no shows`);
  return [...shows.values()];
}

/**
 * The page names months without a year. Only the collected months count, and
 * the weekday shows whether the year is right.
 */
function readShow(
  html: string,
  months: Month[],
): { age: number | null; performances: Performance[] } {
  const where = "show page";
  const info = only(
    parse(html),
    // The page has all of it twice. Only the version for phones has the dates.
    ".d-xl-none .repertoire-info",
    "parts about the show",
    where,
  );

  const performances: Performance[] = [];
  let heading: string | null = null;
  for (const part of info.children) {
    const written = part.querySelector("h2");
    if (written && isMonth(textOf(written))) heading = textOf(written);

    for (const ticket of part.querySelectorAll(".repertoire-dates-wrapper")) {
      if (heading === null) {
        throw new Error(`${where}: a date before any month`);
      }
      const name = heading.toLowerCase();
      const month = months.find((one) => nameOf(one) === name);
      if (month) performances.push(readTicket(ticket, month, heading));
    }
  }
  return { age: youngestAge(info.structuredText), performances };
}

function isMonth(text: string): boolean {
  return Array.from({ length: 12 }, (_, index) =>
    nameOf({ year: 0, month: index + 1 }),
  ).includes(text.toLowerCase());
}

function readTicket(
  ticket: HTMLElement,
  month: Month,
  heading: string,
): Performance {
  const where = "show page";
  const day = textOf(only(ticket, ".repertoire-date", "days", where));
  const weekday = textOf(
    only(ticket, ".repertoire-dates-format span", "weekdays", where),
  );
  // The date, the stage, the time and the link to the tickets.
  const [, stage, time] = only(ticket, ".row", "rows", where).children.map(
    textOf,
  );
  const startsAt = timeOn(month, day, weekday, time ?? "");
  if (!startsAt) {
    throw new Error(
      `${where}: unexpected date ${quoted(`${day} ${heading} ${weekday} ${time}`)}`,
    );
  }
  return { stage, startsAt };
}
