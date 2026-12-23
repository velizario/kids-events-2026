// Reads the pages of the Sofia Puppet Theatre. Pure functions: text in, plain
// records out. A page in an unexpected form is an error, because reading on
// could show parents something wrong.

import { type HTMLElement, NodeType, parse } from "node-html-parser";

/** `month` is 1 to 12. */
export type Month = { year: number; month: number };

export type Hall = "gurko" | "sakazov";

/** `startsAt` is Sofia time, such as "2027-01-10T11:00". */
export type ProgrammeEntry = {
  showId: string;
  title: string;
  url: string;
  hall: Hall;
  startsAt: string;
};

/** Something that is on the page but not for our site. */
export type Skipped = { title: string; reason: string; startsAt?: string };

const SITE = "https://sofiapuppet.com";
const HOSTS = ["sofiapuppet.com", "www.sofiapuppet.com"];

const MONTHS = [
  "Януари",
  "Февруари",
  "Март",
  "Април",
  "Май",
  "Юни",
  "Юли",
  "Август",
  "Септември",
  "Октомври",
  "Ноември",
  "Декември",
];

/** In the order of Date's getUTCDay(). */
const WEEKDAYS = [
  "неделя",
  "понеделник",
  "вторник",
  "сряда",
  "четвъртък",
  "петък",
  "събота",
];

/** The headings of the three blocks, exactly as the theatre writes them. */
const BLOCKS = new Map<string, Hall | "elsewhere">([
  ["Салон “Ген. Гурко 14”", "gurko"],
  ["Салон “Я. Сакъзов 19”", "sakazov"],
  ["Представления на други сцени", "elsewhere"],
]);

const MARKS_FOR_CHILDREN = ["детска", "семейна"];
const MARK_FOR_ADULTS = "за възрастни";

export function programmeUrl({ year, month }: Month): string {
  return `${SITE}/programa.php?year=${year}&month=${twoDigits(month)}`;
}

export function readProgramme(
  html: string,
  month: Month,
): { entries: ProgrammeEntry[]; skipped: Skipped[] } {
  const page = parse(html);
  const where = `programme ${month.year}-${twoDigits(month.month)}`;

  const heading = only(page, "h1.repertoire-season", "headings", where);
  const expected = `Програма ${MONTHS[month.month - 1]} ${month.year}`;
  if (textOf(heading) !== expected) {
    throw new Error(`${where}: unexpected heading ${quoted(heading.text)}`);
  }

  const entries: ProgrammeEntry[] = [];
  const skipped: Skipped[] = [];
  const seen = new Set<string>();
  let itemsRead = 0;

  for (const blockTitle of page.querySelectorAll(".hall-prog-title")) {
    const name = textOf(blockTitle);
    const place = BLOCKS.get(name);
    if (!place) throw new Error(`${where}: unknown hall ${quoted(name)}`);
    if (seen.has(name)) {
      throw new Error(`${where}: hall ${quoted(name)} is there twice`);
    }
    seen.add(name);

    const whereInPage = `${where}, ${name}`;
    const list = only(
      blockTitle.parentNode ?? page,
      ".play-prog-list",
      "lists",
      whereInPage,
    );
    for (const item of itemsOf(list, whereInPage)) {
      itemsRead += 1;
      const { mark, ...entry } = readItem(item, month, whereInPage);
      const { title, startsAt, showId } = entry;
      if (place === "elsewhere") {
        // The page doesn't say where, not even in which town.
        skipped.push({ title, reason: "on another stage", startsAt });
        continue;
      }
      const reason = reasonToSkip(mark, title, showId);
      if (reason) skipped.push({ title, reason, startsAt });
      else entries.push({ ...entry, hall: place });
    }
  }

  for (const name of BLOCKS.keys()) {
    if (!seen.has(name)) throw new Error(`${where}: no hall ${quoted(name)}`);
  }
  const outside = page.querySelectorAll(".play-prog-item").length - itemsRead;
  if (outside > 0) {
    throw new Error(`${where}: ${outside} entries outside the halls`);
  }

  return { entries, skipped };
}

/**
 * The entries of one hall. Anything else in the list is an error: otherwise a
 * page with renamed parts would look like a month without a programme.
 */
function itemsOf(list: HTMLElement, where: string): HTMLElement[] {
  for (const node of list.childNodes) {
    const isItem =
      node.nodeType === NodeType.ELEMENT_NODE &&
      (node as HTMLElement).classList.contains("play-prog-item");
    const isSpace =
      node.nodeType === NodeType.TEXT_NODE && collapsed(node.text) === "";
    if (!isItem && !isSpace) {
      throw new Error(
        `${where}: not an entry in the list: ${quoted(node.text)}`,
      );
    }
  }
  return list.children;
}

function readItem(item: HTMLElement, month: Month, where: string) {
  const [date, link] = item.children;
  const isDateAndLink =
    item.children.length === 2 &&
    date.tagName === "DIV" &&
    link.tagName === "A" &&
    collapsed(item.text) === collapsed(`${date.text} ${link.text}`);
  if (!isDateAndLink) {
    throw new Error(
      `${where}: an entry isn't a date and a link: ${quoted(item.text)}`,
    );
  }

  const startsAt = readDate(textOf(date), month);
  if (!startsAt) {
    throw new Error(`${where}: unexpected date ${quoted(date.text)}`);
  }

  const href = link.getAttribute("href") ?? "";
  const show = readLink(href);
  if (!show) {
    throw new Error(`${where}, ${startsAt}: unexpected link ${quoted(href)}`);
  }

  // The mark is inside the link, after the title.
  const marks = link.querySelectorAll(".recommended-for");
  const mark = collapsed(marks.map(({ text }) => text).join(" "));
  for (const element of marks) element.remove();

  return {
    ...show,
    startsAt,
    title: textOf(link),
    mark: mark.replace(/^[-–—]\s*/, ""),
  };
}

/** Reads "10 Януари, неделя, от 11:00 часа". Null if anything is off. */
function readDate(written: string, { year, month }: Month): string | null {
  const parts =
    /^(\d{1,2}) (\p{L}+), (\p{L}+), от (\d{1,2}):(\d{2}) часа$/u.exec(written);
  if (!parts) return null;

  const [, day, monthName, weekday, hour, minute] = parts;
  const date = new Date(Date.UTC(year, month - 1, Number(day)));
  const isRight =
    monthName === MONTHS[month - 1] &&
    // Date moves 32 January on to February instead of refusing it.
    date.getUTCDate() === Number(day) &&
    weekday === WEEKDAYS[date.getUTCDay()] &&
    Number(hour) <= 23 &&
    Number(minute) <= 59;
  if (!isRight) return null;

  return `${year}-${twoDigits(month)}-${twoDigits(day)}T${twoDigits(hour)}:${minute}`;
}

/** The show that a link leads to. Null if it isn't a show of the theatre. */
function readLink(href: string): { showId: string; url: string } | null {
  if (!URL.canParse(href, SITE)) return null;
  const { protocol, host, pathname, search, hash } = new URL(href, SITE);
  const showId = /___(\d+)$/.exec(pathname + search + hash)?.[1];
  const isShow =
    ["http:", "https:"].includes(protocol) &&
    HOSTS.includes(host) &&
    search === "" &&
    hash === "";
  return showId && isShow ? { showId, url: SITE + pathname } : null;
}

function reasonToSkip(
  mark: string,
  title: string,
  showId: string,
): string | null {
  if (mark === "") return "no mark";
  if (mark === MARK_FOR_ADULTS) return "for adults";
  if (!MARKS_FOR_CHILDREN.includes(mark)) return `unknown mark ${quoted(mark)}`;
  if (title === "") return `no title, show ${showId}`;
  return null;
}

/** The one element that matches. None or several are an error. */
function only(
  parent: HTMLElement,
  selector: string,
  kind: string,
  where: string,
): HTMLElement {
  const found = parent.querySelectorAll(selector);
  if (found.length !== 1) {
    throw new Error(`${where}: ${found.length} ${kind} instead of 1`);
  }
  return found[0];
}

function textOf(element: HTMLElement): string {
  return collapsed(element.text);
}

/** On one line, with single spaces. `\s` includes `&nbsp;`. */
function collapsed(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** A part of a page in a message, short enough for one log line. */
function quoted(text: string): string {
  const line = collapsed(text);
  return `"${line.length > 100 ? `${line.slice(0, 100)}…` : line}"`;
}

function twoDigits(value: number | string): string {
  return String(value).padStart(2, "0");
}
