import { isDay } from "../domain/moment";
import {
  type DateMistake,
  type DateRow,
  isTime,
  MAX_DATES,
  mistakenPart,
  type SubmissionForm,
  type SubmissionMistakes,
} from "../domain/submission";
import {
  dateMistakes,
  datePartLabels,
  fieldLabels,
  formatDateRow,
  texts,
} from "../texts/bg";
import { OTHER_BUTTON } from "./buttons";
import { FormField, Mistake } from "./form-field";
import { FormPart } from "./form-part";
import { dateFieldId } from "./submission-field-ids";
import { fieldMistakeText } from "./submission-mistakes";

const DATES_MISTAKE_ID = "dates-mistake";

/** The rows of dates, and the button for another one. */
export function SubmissionDates({
  form,
  mistakes,
  focusId,
  waiting,
}: {
  form: SubmissionForm;
  mistakes: SubmissionMistakes | null;
  /** The ID of what gets the focus when the page opens. */
  focusId: string | null;
  waiting: boolean;
}) {
  const mistake = fieldMistakeText("dates", mistakes);

  return (
    <FormPart number={2} heading={fieldLabels.dates} hint={texts.datesHint}>
      {mistake && <Mistake id={DATES_MISTAKE_ID}>{mistake}</Mistake>}
      {form.dates.map((row, index) => (
        <DateFields
          key={index}
          row={row}
          index={index}
          mistake={mistakes?.dateRows[index] ?? null}
          aboutAllDates={mistake !== null}
          focusId={focusId}
        />
      ))}
      {form.dates.length < MAX_DATES && (
        <button
          type="submit"
          name="intent"
          value="add-date"
          disabled={waiting}
          className={OTHER_BUTTON}
        >
          {texts.addDate}
        </button>
      )}
    </FormPart>
  );
}

/** One date. Only the first is needed, and an empty one doesn't count. */
function DateFields({
  row,
  index,
  mistake,
  aboutAllDates,
  focusId,
}: {
  row: DateRow;
  index: number;
  mistake: DateMistake | null;
  /** There is a mistake above the rows, which is read with the first field. */
  aboutAllDates: boolean;
  focusId: string | null;
}) {
  const mistakeId = `date-${index + 1}-mistake`;
  const wrongPart = mistake && mistakenPart(row, mistake);

  /** The ID of the mistake that is about this part, if there is one. */
  const mistakeOf = (part: keyof DateRow) => {
    if (part === wrongPart) return mistakeId;
    const isFirst = index === 0 && part === "day";
    return aboutAllDates && isFirst ? DATES_MISTAKE_ID : undefined;
  };

  const field = (part: keyof DateRow, type: "date" | "time") => {
    const id = dateFieldId(index, part);
    return (
      <FormField
        id={id}
        label={datePartLabels[part]}
        required={index === 0 && part !== "end"}
        withStar
        mistakeElsewhere={mistakeOf(part)}
      >
        {(control) => (
          <input
            {...control}
            name={part}
            type={canShow(type, row[part]) ? type : "text"}
            defaultValue={row[part]}
            autoFocus={focusId === id}
            autoComplete="off"
          />
        )}
      </FormField>
    );
  };

  return (
    <fieldset
      className={`min-w-0 border-ink/10 ${index > 0 ? "border-t pt-3.5" : ""}`}
    >
      {/* Floating takes it off the border, where browsers put a legend. */}
      <legend className="float-left w-full font-heading text-2xl font-black">
        {formatDateRow(index + 1)}
      </legend>
      <div className="clear-both">
        {/* As wide as the row: the times are too narrow for it. */}
        {mistake && <Mistake id={mistakeId}>{dateMistakes[mistake]}</Mistake>}
        <div className="mt-1">{field("day", "date")}</div>
      </div>
      <div className="mt-3 grid grid-cols-2 items-end gap-3">
        {field("start", "time")}
        {field("end", "time")}
      </div>
    </fieldset>
  );
}

/** The browser's own field would drop a value that it can't show. */
function canShow(type: "date" | "time", value: string): boolean {
  return value === "" || (type === "date" ? isDay(value) : isTime(value));
}
