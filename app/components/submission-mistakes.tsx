import {
  type FieldMistakes,
  mistakenPart,
  type SubmissionForm,
  type SubmissionMistakes,
} from "../domain/submission";
import {
  dateMistakes,
  fieldLabels,
  fieldMistakes,
  formatDateRow,
  texts,
} from "../texts/bg";
import { dateFieldId, fieldId } from "./submission-field-ids";

export const MISTAKES_ID = "mistakes";

/** What to do about the mistake of one field, if it has one. */
export function fieldMistakeText(
  field: keyof FieldMistakes,
  mistakes: SubmissionMistakes | null,
): string | null {
  const code = mistakes?.fields[field];
  if (!code) return null;
  return (fieldMistakes[field] as Record<string, string>)[code];
}

/** All mistakes above the form, each with a link to its field. */
export function SubmissionMistakeList({
  form,
  mistakes,
  autoFocus,
  onGoToField,
}: {
  form: SubmissionForm;
  mistakes: SubmissionMistakes;
  autoFocus: boolean;
  /** Moves the focus to the field with this ID. */
  onGoToField: (id: string) => void;
}) {
  return (
    <section
      id={MISTAKES_ID}
      tabIndex={-1}
      autoFocus={autoFocus}
      aria-labelledby="mistakes-heading"
      className="mt-6 rounded-2xl border-2 border-action bg-white p-4"
    >
      <h2 id="mistakes-heading" className="text-lg font-bold">
        {texts.mistakesHeading}
      </h2>
      <ul className="mt-2 list-disc space-y-2 pl-5">
        {listMistakes(form, mistakes).map(({ text, target }) => (
          <li key={target}>
            <a
              href={`#${target}`}
              onClick={(click) => {
                // The link itself, which works without scripts, would change
                // the address, and React Router then forgets the mistakes.
                click.preventDefault();
                onGoToField(target);
              }}
              className="underline"
            >
              {text}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** In the order of the form. The dates' rows come right after the dates. */
function listMistakes(form: SubmissionForm, mistakes: SubmissionMistakes) {
  const list: { text: string; target: string }[] = [];
  for (const field of Object.keys(fieldLabels) as (keyof FieldMistakes)[]) {
    const text = fieldMistakeText(field, mistakes);
    if (text) list.push({ text, target: fieldId(field) });
    if (field !== "dates") continue;
    mistakes.dateRows.forEach((mistake, index) => {
      if (!mistake) return;
      list.push({
        text: `${formatDateRow(index + 1)}: ${dateMistakes[mistake]}`,
        target: dateFieldId(index, mistakenPart(form.dates[index], mistake)),
      });
    });
  }
  return list;
}
