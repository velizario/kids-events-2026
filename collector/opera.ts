// Reads the pages of the Sofia Opera and Ballet: its calendar of performances
// for children, and each show's page for the age. It takes facts only, no texts,
// prices or names, until the opera allows more (docs/sources/sofia-opera.md).
// A page in an unexpected form is an error.
import { type HTMLElement, parse } from "node-html-parser";

import {
  addressInSofia,
  nameOf,
  OLDEST_AGE,
  only,
  quoted,
  textOf,
  timeOn,
  twoDigits,
  youngestAge,
} from "./page.ts";
import {
  type CollectedEvent,
  logSkipped,
  type Month,
  type Reading,
  type Skipped,
} from "./source.ts";

export const SITE = "https://www.operasofia.bg";

const ORGANISER = "Софийска опера и балет";
const FOR_CHILDREN = ".icon-performance-children";

type Entry = {
  showId: string;
  title: string;
  hall: string;
  address: string;
  startsAt: string;
};

export async function readEvents({
  read,
  months,
  startedAt,
  log,
}: Reading): Promise<CollectedEvent[]> {
  const entries: Entry[] = [];
  const skipped: Skipped[] = [];
  const events = new Map<string, CollectedEvent>();
  try {
    for (const month of months) {
      const calendar = await read(calendarUrl(month), (html) =>
        readCalendar(html, month),
      );
      // Both are Sofia times written the same way.
      entries.push(
        ...calendar.entries.filter((entry) => entry.startsAt > startedAt),
      );
      skipped.push(...calendar.skipped);
    }

    const ages = new Map<string, number | null>();
    for (const { showId, title, hall, address, startsAt } of entries) {
      const url = `${SITE}/repertoire/${showId}`;
      if (!ages.has(showId)) ages.set(showId, await read(url, readAge));
      const age = ages.get(showId) ?? null;
      if (age !== null && age > OLDEST_AGE) {
        skipped.push({ title, reason: `from age ${age}` });
        continue;
      }

      const key = `${showId}/${hall.toLowerCase()}`;
      const event = events.get(key);
      if (event) {
        event.performances.push(startsAt);
        continue;
      }
      events.set(key, {
        key,
        title,
        category: "concert",
        area: null,
        age_min: age,
        description: null,
        venue: `${ORGANISER}, ${hall}`,
        address,
        organiser: ORGANISER,
        organiser_url: url,
        performances: [startsAt],
      });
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

/** The calendar of one month, with only the performances for children. */
function calendarUrl({ year, month }: Month): string {
  return `${SITE}/calendar/${year}-${twoDigits(month)}?categories[]=5`;
}

function readCalendar(
  html: string,
  month: Month,
): { entries: Entry[]; skipped: Skipped[] } {
  const page = parse(html);
  const written = `${month.year}-${twoDigits(month.month)}`;
  const where = `calendar ${written}`;

  const shown = only(page, "li.active a[data-content]", "chosen months", where);
  if (shown.getAttribute("data-content") !== written) {
    const other = shown.getAttribute("data-content") ?? "";
    throw new Error(`${where}: shows ${quoted(other)}`);
  }
  only(page, `.sob-button-active ${FOR_CHILDREN}`, "filters", where);
  const list = only(page, ".page-calendar__content-wrapper", "lists", where);

  const entries: Entry[] = [];
  const skipped: Skipped[] = [];
  let itemsRead = 0;
  for (const day of list.querySelectorAll(".section")) {
    const [number, name, weekday] = [
      ".day-number",
      ".week",
      ".day-words",
    ].map((part) => textOf(only(day, part, `parts ${part}`, where)));

    for (const item of day.querySelectorAll("article.item")) {
      itemsRead += 1;
      const time = textOf(only(item, ".start-time__hour", "times", where));
      const startsAt =
        name === nameOf(month) ? timeOn(month, number, weekday, time) : null;
      if (!startsAt) {
        throw new Error(
          `${where}: unexpected date ${quoted(`${number} ${name} ${weekday} ${time}`)}`,
        );
      }
      const entry = readItem(item, `${where}, ${startsAt}`);
      if ("reason" in entry) skipped.push({ ...entry, startsAt });
      else entries.push({ ...entry, startsAt });
    }
  }

  const outside = list.querySelectorAll("article").length - itemsRead;
  if (outside > 0) {
    throw new Error(`${where}: ${outside} entries outside the days`);
  }
  return { entries, skipped };
}

function readItem(
  item: HTMLElement,
  where: string,
): Omit<Entry, "startsAt"> | Skipped {
  const title = textOf(
    only(item, ".item__description__name", "titles", where),
  );
  const hall = textOf(only(item, ".item__location__scene", "halls", where));
  const address = addressInSofia(
    textOf(only(item, ".item__location__address", "addresses", where)),
  );
  const href =
    only(item, ".item__description a", "links", where).getAttribute("href") ??
    "";
  const showId = href.startsWith(`${SITE}/`)
    ? /^\/repertoire\/(\d+)$/.exec(href.slice(SITE.length))?.[1]
    : undefined;
  if (!showId) throw new Error(`${where}: unexpected link ${quoted(href)}`);

  if (!item.querySelector(FOR_CHILDREN)) {
    return { title, reason: "no mark for children" };
  }
  if (title === "") return { title, reason: `no title, show ${showId}` };
  if (hall === "") return { title, reason: "no hall" };
  if (address === null) return { title, reason: "not in Sofia" };
  return { showId, title, hall, address };
}

/** The youngest age that the page of a show states. */
function readAge(html: string): number | null {
  const page = parse(html);
  only(page, ".info__main h1.title", "titles", "show page");
  return youngestAge(
    page
      .querySelectorAll(".page-repertoire__performance__review .info")
      .map((element) => element.structuredText)
      .join("\n"),
  );
}
