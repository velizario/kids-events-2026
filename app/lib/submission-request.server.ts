import type { SubmissionForm } from "../domain/submission";
import { readSubmissionForm, TRAP_FIELD } from "../domain/submission-fields";

/** The longest valid form is far below it, also with encoded letters. */
const MAX_BYTES = 64 * 1024;

export type SubmissionRequest = {
  /** Which button was pressed; "" if the request doesn't say. */
  intent: string;
  /** Something is in the field that people don't see. */
  isTrapFilled: boolean;
  form: SubmissionForm;
};

/**
 * What a visitor sent with the form, or null if it is too large. What isn't a
 * form at all is an empty one.
 */
export async function readSubmissionRequest(
  request: Request,
): Promise<SubmissionRequest | null> {
  const body = await readBody(request);
  if (body === null) return null;

  const fields = new URLSearchParams(body);
  return {
    intent: fields.get("intent") ?? "",
    isTrapFilled: fields.getAll(TRAP_FIELD).some((value) => value !== ""),
    form: readSubmissionForm(fields),
  };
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
