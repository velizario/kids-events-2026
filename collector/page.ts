// What the readers of all sources need to read a page: its parts, its text and
// its dates. Anything unexpected is for the reader to refuse.
import type { HTMLElement } from "node-html-parser";

import type { Month } from "./source.ts";

const MONTHS = [
  "януари",
  "февруари",
  "март",
  "април",
  "май",
  "юни",
  "юли",
  "август",
  "септември",
  "октомври",
  "ноември",
  "декември",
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

export const OLDEST_AGE = 12;

/** The name in small letters. */
export function nameOf({ month }: Month): string {
  return MONTHS[month - 1];
}

/**
 * The Sofia time of a performance, such as "2027-01-10T11:00", from what a page
 * says: the day as a number, the weekday in small letters and the time as
 * "11:00". Null if there is no such day or time, or on another weekday.
 */
export function timeOn(
  { year, month }: Month,
  day: string,
  weekday: string,
  time: string,
): string | null {
  const [, hour, minute] = /^(\d{1,2}):(\d{2})$/.exec(time) ?? [];
  if (!/^\d{1,2}$/.test(day) || hour === undefined) return null;

  const date = new Date(Date.UTC(year, month - 1, Number(day)));
  const isRight =
    // Date moves 32 January on to February instead of refusing it.
    date.getUTCDate() === Number(day) &&
    weekday === WEEKDAYS[date.getUTCDay()] &&
    Number(hour) <= 23 &&
    Number(minute) <= 59;
  if (!isRight) return null;

  return `${year}-${twoDigits(month)}-${twoDigits(day)}T${twoDigits(hour)}:${minute}`;
}

/** The one element that matches. None or several are an error. */
export function only(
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

export function textOf(element: HTMLElement): string {
  return collapsed(element.text);
}

/** On one line, with single spaces. `\s` includes `&nbsp;`. */
export function collapsed(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** A part of a page in a message, short enough for one log line. */
export function quoted(text: string): string {
  const line = collapsed(text);
  return `"${line.length > 100 ? `${line.slice(0, 100)}…` : line}"`;
}

export function twoDigits(value: number | string): string {
  return String(value).padStart(2, "0");
}

/** About money or performers, where an age says nothing about the audience. */
const OTHER_AGES = /цен|билет|вход|плаща|такса|€|евро|лв|участва|играят/i;

/**
 * The youngest age for which a text says the show is, such as 3 for "за деца
 * над 3 години". Null if it says none, or different ones.
 */
export function youngestAge(text: string): number | null {
  const ages = new Set<number>();
  for (const sentence of text.split(/[.!?\n]/)) {
    if (OTHER_AGES.test(sentence)) continue;
    const stated = collapsed(sentence).matchAll(
      /(?<!\p{L})за (?:малки и големи )?деца(?:та)? ?\(?(?:на възраст )?(?:над|от) (\d{1,2}) ?(?:г|год|години|годишна възраст)(?!\p{L})/giu,
    );
    for (const [, age] of stated) ages.add(Number(age));
  }
  return ages.size === 1 ? [...ages][0] : null;
}

/** Without the town, which the site adds itself. Null outside Sofia. */
export function addressInSofia(written: string): string | null {
  const town = /^(?:София 1\d{3}|(?:1\d{3} )?София),? (?=\S)/;
  const address = collapsed(written);
  return town.test(address) ? address.replace(town, "") : null;
}
