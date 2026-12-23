import {
  type DateRow,
  EMPTY_FORM,
  EMPTY_ROW,
  isEmptyRow,
  MAX_DATES,
  type SubmissionForm,
  TEXT_FIELDS,
} from "./submission";

/**
 * A field that people don't see. Whoever fills it in is probably a program.
 * Browsers and password managers know no detail of a person by this name.
 */
export const TRAP_FIELD = "remarks";

/**
 * The form as typed, from the fields of a request. Anything can be in them: one
 * that is missing is empty, and of a repeated one the first counts.
 */
export function readSubmissionForm(fields: URLSearchParams): SubmissionForm {
  const form = { ...EMPTY_FORM };
  for (const name of TEXT_FIELDS) form[name] = fields.get(name) ?? "";
  form.free = fields.has("free");
  form.dates = readRows(fields);
  return form;
}

/**
 * The form sends all three parts of each row, also empty ones, so the same
 * places belong together. Rows stay in their place, except when there are more
 * than the form ever has: then the empty ones go, and one date above the limit
 * is enough for the request to be refused.
 */
function readRows(fields: URLSearchParams): DateRow[] {
  const [days, starts, ends] = ["day", "start", "end"].map((part) =>
    fields.getAll(part),
  );
  const rows = Array.from(
    { length: Math.max(days.length, starts.length, ends.length) },
    (_, index) => ({
      day: days[index] ?? "",
      start: starts[index] ?? "",
      end: ends[index] ?? "",
    }),
  );
  const kept =
    rows.length > MAX_DATES + 1
      ? rows.filter((row) => !isEmptyRow(row)).slice(0, MAX_DATES + 1)
      : rows;
  return kept.length > 0 ? kept : [EMPTY_ROW];
}
