// What a visitor types to send an event for approval, and its rules. The
// database checks everything again in `submit_event()`: whatever is accepted
// here has to be accepted there too, so a rule changes in both places.
import { hasOtherLetters, isEmailAddress } from "./email-address";
import type { EventCategory } from "./event-card";
import { sofiaDay } from "./event-details";
import { AGES, AREA_NAMES, AREAS, CATEGORIES } from "./event-filters";
import { isDay, sofiaMoment } from "./moment";

/**
 * The most characters of each text, counted without the space around it and
 * with a line break as one. An emoji can be one character here and two for
 * `maxLength` in HTML.
 */
export const TEXT_LIMITS = {
  title: 120,
  description: 2000,
  venue: 120,
  address: 200,
  organiser: 120,
  organiserUrl: 500,
  contactEmail: 254,
} as const;
export const MAX_DATES = 10;
/** In euro; the most that the database can hold. */
const MAX_PRICE = 999999.99;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** One row of the form, in Sofia time. An empty text is nothing entered. */
export type DateRow = {
  /** YYYY-MM-DD */
  day: string;
  /** HH:MM */
  start: string;
  /** HH:MM */
  end: string;
};

/** The form as typed. An empty text is nothing entered or chosen. */
export type SubmissionForm = Record<keyof typeof TEXT_LIMITS, string> & {
  /** One of `CATEGORIES`. */
  category: string;
  /** One of `AREAS`, as in the address of a filtered list. */
  area: string;
  /** Both ages are one of `AGES`. */
  ageMin: string;
  ageMax: string;
  free: boolean;
  /** The only price, or the lowest. */
  priceMin: string;
  priceMax: string;
  dates: DateRow[];
};

/** The fields of the form that hold one text, by their names in a request. */
export const TEXT_FIELDS = [
  "title",
  "category",
  "description",
  "venue",
  "address",
  "area",
  "ageMin",
  "ageMax",
  "priceMin",
  "priceMax",
  "organiser",
  "organiserUrl",
  "contactEmail",
] as const satisfies (keyof SubmissionForm)[];

export const EMPTY_ROW: DateRow = { day: "", start: "", end: "" };

export const EMPTY_FORM: SubmissionForm = {
  title: "",
  category: "",
  description: "",
  venue: "",
  address: "",
  area: "",
  ageMin: "",
  ageMax: "",
  free: false,
  priceMin: "",
  priceMax: "",
  organiser: "",
  organiserUrl: "",
  contactEmail: "",
  dates: [EMPTY_ROW],
};

/** What `submit_event()` takes. A detail that isn't known is null. */
export type Submission = {
  title: string;
  category: EventCategory;
  description: string;
  venue: string;
  address: string;
  /** The name of the district. */
  area: string | null;
  age_min: number;
  age_max: number | null;
  /** Free is 0 and 0, and one price is the same amount twice. */
  price_min: number | null;
  price_max: number | null;
  organiser: string;
  organiser_url: string | null;
  contact_email: string;
  /** ISO 8601 moments in UTC, in the order of the form. */
  performances: { starts_at: string; ends_at: string | null }[];
};

/** `unreadable` is a character that the database can't store. */
type TextMistake = "missing" | "tooLong" | "unreadable";

/** What can be wrong with each field. */
export type FieldMistakes = {
  title: TextMistake;
  category: "missing" | "unknown";
  description: TextMistake;
  /** About all rows together. */
  dates: "missing" | "tooMany";
  venue: TextMistake;
  address: TextMistake;
  area: "unknown";
  ageMin: "missing" | "unknown";
  ageMax: "unknown" | "belowYoungest";
  free: "withPrice";
  priceMin: "missing" | "invalid" | "tooHigh";
  priceMax: "invalid" | "tooHigh" | "belowLowest";
  organiser: TextMistake;
  organiserUrl: "invalid" | "tooLong" | "unreadable";
  contactEmail: TextMistake | "invalid" | "notLatin";
};

/** What can be wrong with one row of dates. */
export type DateMistake =
  | "missingDay"
  | "missingStart"
  | "invalidDay"
  | "invalidTime"
  | "skippedTime"
  | "past"
  | "tooFar"
  | "repeated"
  | "endNotAfterStart"
  | "tooLong";

export type SubmissionMistakes = {
  /** Only the fields that have a mistake. */
  fields: Partial<FieldMistakes>;
  /** One entry for each row of the form, also for the empty ones. */
  dateRows: (DateMistake | null)[];
};

// Space, control characters and invisible ones. That is more than the database
// sees as space, which depends on its version and language.
export const VISIBLE = /[^\s\p{Cc}\p{Cf}]/u;
const WEB_ADDRESS = /^https?:\/\/[^\s\p{Cc}\p{Cf}]+$/u;
/** Half of a character, such as half an emoji. */
const LONE_SURROGATE = /\p{Cs}/u;

/** The event as it is sent to the database, or everything wrong with the form. */
export function parseSubmission(
  form: SubmissionForm,
  now: Date,
):
  | { submission: Submission; mistakes: null }
  | { submission: null; mistakes: SubmissionMistakes } {
  const fields: Partial<FieldMistakes> = {};

  const texts = {
    title: clean(form.title),
    description: clean(form.description),
    venue: clean(form.venue),
    address: clean(form.address),
    organiser: clean(form.organiser),
    contactEmail: clean(form.contactEmail),
  };
  for (const field of Object.keys(texts) as (keyof typeof texts)[]) {
    const mistake = VISIBLE.test(texts[field])
      ? textMistake(texts[field], TEXT_LIMITS[field])
      : blankMistake(texts[field]);
    if (mistake) fields[field] = mistake;
  }
  if (!fields.contactEmail && !isEmailAddress(texts.contactEmail)) {
    fields.contactEmail = hasOtherLetters(texts.contactEmail)
      ? "notLatin"
      : "invalid";
  }

  const organiserUrl = clean(form.organiserUrl);
  if (organiserUrl !== "") {
    const mistake = textMistake(organiserUrl, TEXT_LIMITS.organiserUrl);
    if (mistake) fields.organiserUrl = mistake;
    else if (!WEB_ADDRESS.test(organiserUrl)) fields.organiserUrl = "invalid";
  }

  const category = CATEGORIES.find((option) => option === form.category);
  if (!category) fields.category = form.category === "" ? "missing" : "unknown";
  const area = AREAS.find((option) => option === form.area);
  if (!area && form.area !== "") fields.area = "unknown";

  const ageMin = AGES.find((age) => String(age) === form.ageMin);
  const ageMax = AGES.find((age) => String(age) === form.ageMax);
  if (ageMin === undefined) {
    fields.ageMin = form.ageMin === "" ? "missing" : "unknown";
  }
  if (ageMax === undefined) {
    if (form.ageMax !== "") fields.ageMax = "unknown";
  } else if (ageMin !== undefined && ageMax < ageMin) {
    fields.ageMax = "belowYoungest";
  }

  const price = parsePrice(form);
  const dates = parseDates(form.dates, now);
  Object.assign(fields, price.mistakes, dates.mistakes);

  if (
    !category ||
    ageMin === undefined ||
    Object.keys(fields).length > 0 ||
    dates.rows.some((mistake) => mistake !== null)
  ) {
    return { submission: null, mistakes: { fields, dateRows: dates.rows } };
  }
  return {
    submission: {
      title: texts.title,
      category,
      description: texts.description,
      venue: texts.venue,
      address: texts.address,
      area: area ? AREA_NAMES[area] : null,
      age_min: ageMin,
      age_max: ageMax ?? null,
      price_min: price.min,
      price_max: price.max,
      organiser: texts.organiser,
      organiser_url: organiserUrl || null,
      contact_email: texts.contactEmail,
      performances: dates.performances,
    },
    mistakes: null,
  };
}

/** The part of a row that its mistake is about. */
export function mistakenPart(
  { day, start }: DateRow,
  mistake: DateMistake,
): keyof DateRow {
  switch (mistake) {
    case "missingStart":
      return "start";
    case "invalidTime":
    case "skippedTime":
      // Either time can be the wrong one.
      return sofiaMoment(day.trim(), start.trim()) ? "end" : "start";
    case "endNotAfterStart":
    case "tooLong":
      return "end";
    default:
      return "day";
  }
}

/** Nothing was entered, so the row doesn't count as a date. */
export function isEmptyRow({ day, start, end }: DateRow): boolean {
  return (day + start + end).trim() === "";
}

/**
 * Browsers send line breaks as CRLF. All CRs before an LF go, or the database
 * would still find a CRLF in what is left of CR CR LF.
 */
export function clean(typed: string): string {
  return typed.replace(/\r+\n/g, "\n").trim();
}

function isUnreadable(text: string): boolean {
  return text.includes("\0") || LONE_SURROGATE.test(text);
}

function blankMistake(text: string): "missing" | "unreadable" {
  return isUnreadable(text) ? "unreadable" : "missing";
}

export function textMistake(
  text: string,
  limit: number,
): "tooLong" | "unreadable" | null {
  if (isUnreadable(text)) return "unreadable";
  // By character and not by UTF-16 unit, as the database counts.
  return Array.from(text).length > limit ? "tooLong" : null;
}

type Prices = {
  min: number | null;
  max: number | null;
  mistakes: Pick<Partial<FieldMistakes>, "free" | "priceMin" | "priceMax">;
};

function parsePrice(form: SubmissionForm): Prices {
  const typedMin = form.priceMin.trim();
  const typedMax = form.priceMax.trim();
  const refused = (mistakes: Prices["mistakes"]): Prices => ({
    min: null,
    max: null,
    mistakes,
  });

  if (form.free) {
    return typedMin === "" && typedMax === ""
      ? { min: 0, max: 0, mistakes: {} }
      : refused({ free: "withPrice" });
  }

  const min = parseAmount(typedMin);
  const max = parseAmount(typedMax);
  const mistakes: Prices["mistakes"] = {};
  if (typeof min === "string") mistakes.priceMin = min;
  if (typeof max === "string") mistakes.priceMax = max;
  if (min === null && max !== null) mistakes.priceMin = "missing";
  if (typeof min === "string" || typeof max === "string") {
    return refused(mistakes);
  }
  if (min === null) {
    return max === null ? { min, max, mistakes } : refused(mistakes);
  }
  if (max !== null && max < min) return refused({ priceMax: "belowLowest" });
  return { min, max: max ?? min, mistakes };
}

/** Null if nothing was typed. */
function parseAmount(typed: string): number | "invalid" | "tooHigh" | null {
  if (typed === "") return null;
  if (!/^\d+([.,]\d{1,2})?$/.test(typed)) return "invalid";
  const amount = Number(typed.replace(",", "."));
  return amount > MAX_PRICE ? "tooHigh" : amount;
}

function parseDates(
  typedRows: DateRow[],
  now: Date,
): {
  performances: Submission["performances"];
  mistakes: Pick<Partial<FieldMistakes>, "dates">;
  rows: SubmissionMistakes["dateRows"];
} {
  const rows = typedRows.map(({ day, start, end }) => ({
    day: day.trim(),
    start: start.trim(),
    end: end.trim(),
  }));
  const count = rows.filter((row) => !isEmptyRow(row)).length;
  if (count === 0 || count > MAX_DATES) {
    return {
      performances: [],
      mistakes: { dates: count === 0 ? "missing" : "tooMany" },
      rows: rows.map(() => null),
    };
  }

  const performances: Submission["performances"] = [];
  const earlierStarts = new Set<string>();
  const rowMistakes = rows.map((row) => {
    if (isEmptyRow(row)) return null;
    const start = parseStart(row, now);
    if (typeof start === "string") return start;
    const startsAt = start.toISOString();
    if (earlierStarts.has(startsAt)) return "repeated";
    earlierStarts.add(startsAt);

    const end = row.end === "" ? null : parseEnd(row, start);
    if (typeof end === "string") return end;
    performances.push({
      starts_at: startsAt,
      ends_at: end && end.toISOString(),
    });
    return null;
  });
  return { performances, mistakes: {}, rows: rowMistakes };
}

function parseStart({ day, start }: DateRow, now: Date): Date | DateMistake {
  if (day === "") return "missingDay";
  if (start === "") return "missingStart";
  if (!isDay(day)) return "invalidDay";
  if (!isTime(start)) return "invalidTime";

  const latest = yearAfter(now);
  // By day first, so that a time is called skipped only on a day that counts.
  if (day < sofiaDay(now.toISOString())) return "past";
  if (day > sofiaDay(latest.toISOString())) return "tooFar";
  const moment = sofiaMoment(day, start);
  if (!moment) return "skippedTime";
  if (moment <= now) return "past";
  return moment > latest ? "tooFar" : moment;
}

/** The end of a row whose start is right. */
function parseEnd({ day, end }: DateRow, start: Date): Date | DateMistake {
  if (!isTime(end)) return "invalidTime";
  const moment = sofiaMoment(day, end);
  if (!moment) return "skippedTime";
  if (moment <= start) return "endNotAfterStart";
  // Possible only on the day in October that has 25 hours.
  return moment.getTime() - start.getTime() > DAY_IN_MS ? "tooLong" : moment;
}

/** Written as HH:MM. */
export function isTime(typed: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(typed);
}

/**
 * The same date and time a year later in UTC. A year after 29 February is 28
 * February, as in the database; Date alone would move on to 1 March.
 */
function yearAfter(moment: Date): Date {
  const later = new Date(moment);
  later.setUTCFullYear(later.getUTCFullYear() + 1);
  if (later.getUTCMonth() !== moment.getUTCMonth()) later.setUTCDate(0);
  return later;
}
