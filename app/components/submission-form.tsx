import type { HTMLInputTypeAttribute, InputHTMLAttributes } from "react";
import { Form } from "react-router";

import { isDay } from "../domain/moment";
import {
  AGES,
  AREA_NAMES,
  AREAS,
  CATEGORIES,
} from "../domain/event-filters";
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
  categoryNames,
  dateMistakes,
  datePartLabels,
  fieldLabels,
  formatAgeChoice,
  formatDateRow,
  texts,
} from "../texts/bg";
import { FormField, Mistake, RequiredOrNot } from "./form-field";
import { dateFieldId, fieldId } from "./submission-field-ids";
import {
  fieldMistakeText,
  MISTAKES_ID,
  SubmissionMistakeList,
} from "./submission-mistakes";

export const FORM_HEADING_ID = "form-heading";
const DATES_MISTAKE_ID = "dates-mistake";

type Fields = {
  form: SubmissionForm;
  mistakes: SubmissionMistakes | null;
};

/**
 * The form for sending an event, filled in with `form`. The browser keeps what
 * is typed, so an answer with the same fields changes nothing in them.
 */
export function SubmissionFormView({
  form,
  mistakes,
  focusId,
  waiting,
  onGoToField,
}: Fields & {
  /** The ID of what gets the focus when the page opens. */
  focusId: string | null;
  /** An answer is on its way, so nothing can be sent again. */
  waiting: boolean;
  /** Moves the focus to the field with this ID. */
  onGoToField: (id: string) => void;
}) {
  const fields = { form, mistakes };

  return (
    <main className="mx-auto max-w-xl p-6">
      <h1
        id={FORM_HEADING_ID}
        tabIndex={-1}
        autoFocus={focusId === FORM_HEADING_ID}
        className="text-3xl font-bold outline-hidden"
      >
        {texts.submitTitle}
      </h1>
      <p className="mt-2">{texts.submitIntro}</p>
      <p className="mt-2">{texts.noChildrenData}</p>
      {mistakes && (
        <SubmissionMistakeList
          form={form}
          mistakes={mistakes}
          autoFocus={focusId === MISTAKES_ID}
          onGoToField={onGoToField}
        />
      )}
      {/* The focus goes to what is new, so the page needn't go to its top. */}
      <Form
        method="post"
        noValidate
        preventScrollReset
        className="relative mt-6 grid gap-6"
      >
        {/* Enter in a field presses the form's first button. */}
        <button
          type="submit"
          name="intent"
          value="preview"
          disabled={waiting}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        >
          {texts.toPreview}
        </button>
        <TextField {...fields} name="title" autoComplete="off" />
        <Choice
          {...fields}
          name="category"
          options={CATEGORIES.map((category) => ({
            value: category,
            name: categoryNames[category],
          }))}
        />
        <FormField
          id={fieldId("description")}
          label={fieldLabels.description}
          required
          mistake={fieldMistakeText("description", mistakes)}
        >
          {(control) => (
            <textarea
              {...control}
              name="description"
              defaultValue={form.description}
              rows={7}
            />
          )}
        </FormField>
        <Dates {...fields} focusId={focusId} waiting={waiting} />
        <TextField {...fields} name="venue" autoComplete="off" />
        {/* The browser would offer the sender's own address. */}
        <TextField {...fields} name="address" autoComplete="off" />
        <Choice
          {...fields}
          name="area"
          options={AREAS.map((area) => ({
            value: area,
            name: AREA_NAMES[area],
          }))}
        />
        <Choice {...fields} name="ageMin" options={AGE_OPTIONS} />
        <Choice {...fields} name="ageMax" options={AGE_OPTIONS} />
        <Price {...fields} />
        <TextField
          {...fields}
          name="organiser"
          hint={texts.organiserHint}
          autoComplete="organization"
        />
        <TextField
          {...fields}
          name="organiserUrl"
          type="url"
          hint={texts.organiserUrlHint}
          autoComplete="url"
        />
        <TextField
          {...fields}
          name="contactEmail"
          type="email"
          hint={texts.contactEmailHint}
          autoComplete="email"
        />
        <button
          type="submit"
          name="intent"
          value="preview"
          disabled={waiting}
          className="rounded-2xl bg-action px-4 py-3 text-center font-bold text-white disabled:opacity-60"
        >
          {texts.toPreview}
        </button>
      </Form>
    </main>
  );
}

const AGE_OPTIONS = AGES.map((age) => ({
  value: String(age),
  name: formatAgeChoice(age),
}));

const OPTIONAL_FIELDS: readonly string[] = [
  "area",
  "ageMax",
  "priceMin",
  "priceMax",
  "organiserUrl",
];

function TextField({
  form,
  mistakes,
  name,
  type = "text",
  hint,
  autoComplete,
  inputMode,
}: Fields & {
  name:
    | "title"
    | "venue"
    | "address"
    | "priceMin"
    | "priceMax"
    | "organiser"
    | "organiserUrl"
    | "contactEmail";
  type?: HTMLInputTypeAttribute;
  hint?: string;
} & Pick<
    InputHTMLAttributes<HTMLInputElement>,
    "autoComplete" | "inputMode"
  >) {
  return (
    <FormField
      id={fieldId(name)}
      label={fieldLabels[name]}
      required={!OPTIONAL_FIELDS.includes(name)}
      hint={hint}
      mistake={fieldMistakeText(name, mistakes)}
    >
      {(control) => (
        <input
          {...control}
          name={name}
          type={type}
          defaultValue={form[name]}
          autoComplete={autoComplete}
          inputMode={inputMode}
        />
      )}
    </FormField>
  );
}

function Choice({
  form,
  mistakes,
  name,
  options,
}: Fields & {
  name: "category" | "area" | "ageMin" | "ageMax";
  options: { value: string; name: string }[];
}) {
  return (
    <FormField
      id={fieldId(name)}
      label={fieldLabels[name]}
      required={!OPTIONAL_FIELDS.includes(name)}
      mistake={fieldMistakeText(name, mistakes)}
    >
      {(control) => (
        <select {...control} name={name} defaultValue={form[name]}>
          <option value="">{texts.choose}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.name}
            </option>
          ))}
        </select>
      )}
    </FormField>
  );
}

function Dates({
  form,
  mistakes,
  focusId,
  waiting,
}: Fields & { focusId: string | null; waiting: boolean }) {
  const mistake = fieldMistakeText("dates", mistakes);

  return (
    <fieldset className="min-w-0">
      <legend className="text-xl font-bold">{fieldLabels.dates}</legend>
      <p className="text-muted">{texts.datesHint}</p>
      {mistake && <Mistake id={DATES_MISTAKE_ID}>{mistake}</Mistake>}
      <div className="mt-3 grid gap-4">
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
      </div>
      {form.dates.length < MAX_DATES && (
        <button
          type="submit"
          name="intent"
          value="add-date"
          disabled={waiting}
          className="mt-4 w-full rounded-2xl border border-ink bg-white px-4 py-3 text-center font-bold disabled:opacity-60"
        >
          {texts.addDate}
        </button>
      )}
    </fieldset>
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
    <fieldset className="min-w-0 rounded-2xl border border-line bg-white px-4 pb-4">
      {/* Floating takes it off the border, where browsers put a legend. */}
      <legend className="float-left mt-3 w-full text-lg font-bold">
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

function Price(fields: Fields) {
  const mistake = fieldMistakeText("free", fields.mistakes);
  const id = fieldId("free");
  const mistakeId = `${id}-mistake`;

  return (
    <fieldset className="grid min-w-0 gap-4">
      <legend className="text-xl font-bold">{texts.priceFilter}</legend>
      <p className="text-muted">{texts.priceHint}</p>
      <div>
        <label
          htmlFor={id}
          className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl bg-white px-3 py-2 has-checked:bg-tile-sun ${mistake ? "border-2 border-action" : "border border-ink"}`}
        >
          <input
            id={id}
            type="checkbox"
            name="free"
            value="yes"
            defaultChecked={fields.form.free}
            aria-describedby={mistake ? mistakeId : undefined}
            aria-invalid={mistake ? true : undefined}
            className="size-5 shrink-0 accent-ink"
          />
          <span className="font-bold">
            {fieldLabels.free} <RequiredOrNot required={false} />
          </span>
        </label>
        {mistake && <Mistake id={mistakeId}>{mistake}</Mistake>}
      </div>
      <TextField
        {...fields}
        name="priceMin"
        inputMode="decimal"
        autoComplete="off"
      />
      <TextField
        {...fields}
        name="priceMax"
        inputMode="decimal"
        autoComplete="off"
      />
    </fieldset>
  );
}
