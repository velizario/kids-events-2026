import {
  type DateRow,
  EMPTY_FORM,
  EMPTY_ROW,
  isEmptyRow,
  MAX_DATES,
  type SubmissionForm,
  TEXT_FIELDS,
} from "../domain/submission";

/** The longest valid form is far below it, also with encoded letters. */
const MAX_BYTES = 64 * 1024;

export type SubmissionRequest = {
  /** Which button was pressed; "" if the request doesn't say. */
  intent: string;
  form: SubmissionForm;
};

/**
 * What a visitor sent with the form, or null if it is too large. Anything can
 * be in a request: a field that is missing is empty, of a repeated one the
 * first counts, and what isn't a form at all is an empty one.
 */
export async function readSubmissionRequest(
  request: Request,
): Promise<SubmissionRequest | null> {
  const body = await readBody(request);
  if (body === null) return null;

  const fields = new URLSearchParams(body);
  const form = { ...EMPTY_FORM };
  for (const name of TEXT_FIELDS) form[name] = fields.get(name) ?? "";
  form.free = fields.has("free");
  form.dates = readRows(fields);
  return { intent: fields.get("intent") ?? "", form };
}

/** Counts while reading: a request doesn't have to state its size. */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get("Content-Length")) > MAX_BYTES) return null;
  if (!request.body) return "";

  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for await (const chunk of request.body) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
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
