import type { HTMLInputTypeAttribute, InputHTMLAttributes } from "react";
import { Form } from "react-router";

import {
  AGES,
  AREA_NAMES,
  AREAS,
  CATEGORIES,
} from "../domain/event-filters";
import type { SubmissionForm, SubmissionMistakes } from "../domain/submission";
import type { SubmissionNotice } from "../domain/submission-step";
import { accountTexts } from "../texts/accounts-bg";
import {
  categoryNames,
  fieldLabels,
  formatAgeChoice,
  submissionNotices,
  texts,
} from "../texts/bg";
import { ChoiceGroup } from "./choice-group";
import { FormField, Mistake, StarExplanation } from "./form-field";
import { SubmissionDates } from "./submission-dates";
import {
  fieldId,
  FORM_HEADING_ID,
  MISTAKES_ID,
  NOTICE_ID,
} from "./submission-field-ids";
import { fieldMistakeText, SubmissionMistakeList } from "./submission-mistakes";
import { TrapField } from "./trap-field";

type Fields = {
  form: SubmissionForm;
  mistakes: SubmissionMistakes | null;
};

/**
 * The form for sending an event, filled in with `form`. The browser keeps what
 * is typed, so an answer with the same fields changes nothing in them.
 */
export function SubmissionFormView({
  heading,
  intro,
  form,
  accountEmail,
  hasAccounts,
  mistakes,
  notice,
  focusId,
  historyState,
  waiting,
  onGoToField,
}: Fields & {
  heading: string;
  intro: string;
  /** The address of the organiser who is signed in, if somebody is. */
  accountEmail: string | null;
  /** Organisers can sign in on this site. */
  hasAccounts: boolean;
  /** Why nothing came of the last request. */
  notice: SubmissionNotice | null;
  /** The ID of what gets the focus when the page opens. */
  focusId: string | null;
  /** What the browser's history keeps about this place. */
  historyState: string | null;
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
        {heading}
      </h1>
      <p className="mt-2">{intro}</p>
      <p className="mt-2">{texts.noChildrenData}</p>
      <StarExplanation />
      {hasAccounts && accountEmail === null && (
        <p className="mt-2">
          {accountTexts.signInToFollow}{" "}
          <a href="/sign-in" className="inline-block py-2 underline">
            {accountTexts.signInTitle}
          </a>
        </p>
      )}
      {notice && (
        <section
          id={NOTICE_ID}
          tabIndex={-1}
          autoFocus={focusId === NOTICE_ID}
          aria-labelledby="notice-text"
          className="mt-6 rounded-2xl border-2 border-action bg-white p-4"
        >
          <p id="notice-text" className="font-bold">
            {submissionNotices[notice]}
          </p>
        </section>
      )}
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
        state={historyState}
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
        <TrapField form={form} />
        <TextField {...fields} name="title" required autoComplete="off" />
        <ChoiceGroup
          id={fieldId("category")}
          name="category"
          label={fieldLabels.category}
          chosen={form.category}
          mistake={fieldMistakeText("category", mistakes)}
          options={CATEGORIES.map((category) => ({
            value: category,
            name: categoryNames[category],
          }))}
        />
        <FormField
          id={fieldId("description")}
          label={fieldLabels.description}
          required
          withStar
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
        <SubmissionDates {...fields} focusId={focusId} waiting={waiting} />
        <TextField {...fields} name="venue" required autoComplete="off" />
        {/* The browser would offer the sender's own address. */}
        <TextField {...fields} name="address" required autoComplete="off" />
        <Choice
          {...fields}
          name="area"
          options={AREAS.map((area) => ({
            value: area,
            name: AREA_NAMES[area],
          }))}
        />
        <Choice {...fields} name="ageMin" required options={AGE_OPTIONS} />
        <Choice {...fields} name="ageMax" options={AGE_OPTIONS} />
        <Price {...fields} />
        <TextField
          {...fields}
          name="organiser"
          required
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
        <div>
          {accountEmail === null ? (
            <TextField
              {...fields}
              name="contactEmail"
              required
              type="email"
              hint={texts.contactEmailHint}
              autoComplete="email"
            />
          ) : (
            <>
              <p className="wrap-anywhere">
                {texts.yourEmail}: <strong>{accountEmail}</strong>
              </p>
              <p className="text-muted">{accountTexts.sentFromAccount}</p>
              {/* Still there if the session ends before the event is sent. */}
              <input type="hidden" name="contactEmail" value={accountEmail} />
            </>
          )}
          {/* In a new tab, so that nothing typed is lost. */}
          <a
            href="/privacy"
            target="_blank"
            className="mt-1 inline-block py-2 underline"
          >
            {texts.toPrivacyNotice}
            <span className="sr-only"> ({texts.opensNewTab})</span>
          </a>
          <a
            href="/terms"
            target="_blank"
            className="block w-fit py-2 underline"
          >
            {texts.toTerms}
            <span className="sr-only"> ({texts.opensNewTab})</span>
          </a>
        </div>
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

function TextField({
  form,
  mistakes,
  name,
  required = false,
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
  required?: boolean;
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
      required={required}
      withStar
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
  required = false,
  options,
}: Fields & {
  name: "area" | "ageMin" | "ageMax";
  required?: boolean;
  options: { value: string; name: string }[];
}) {
  return (
    <FormField
      id={fieldId(name)}
      label={fieldLabels[name]}
      required={required}
      withStar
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
          <span className="font-bold">{fieldLabels.free}</span>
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
