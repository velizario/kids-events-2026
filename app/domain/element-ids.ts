// IDs of elements that both app/lib/ and app/components/ use.
import type { DateRow, FieldMistakes } from "./submission";

export const FORM_HEADING_ID = "form-heading";
export const PREVIEW_HEADING_ID = "preview-heading";
export const MISTAKES_ID = "mistakes";
export const WRITTEN_KIND_ID = "written-kind";
/** The name under which the kind is sent. */
export const KIND_FIELD_NAME = "category";

export const DECISION_ID = "decision";
export const REASON_ID = "reason";
export const NOTICE_ID = "notice";

export function dateFieldId(row: number, part: keyof DateRow): string {
  return `date-${row + 1}-${part}`;
}

/** What a link to a field leads to; for all dates together it is the first. */
export function fieldId(field: keyof FieldMistakes): string {
  return field === "dates" ? dateFieldId(0, "day") : `field-${field}`;
}
