import type { SubmissionForm } from "../domain/submission";
import { readSubmissionForm, TRAP_FIELD } from "../domain/submission-fields";
import { readFormFields } from "./form-fields.server";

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
  const fields = await readFormFields(request);
  if (!fields) return null;

  return {
    intent: fields.get("intent") ?? "",
    isTrapFilled: fields.getAll(TRAP_FIELD).some((value) => value !== ""),
    form: readSubmissionForm(fields),
  };
}
