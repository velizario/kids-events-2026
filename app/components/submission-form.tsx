import {
  type HTMLInputTypeAttribute,
  type InputHTMLAttributes,
  type ReactNode,
  useEffect,
  useState,
} from "react";
import { Form } from "react-router";

import {
  fieldId,
  FORM_HEADING_ID,
  MISTAKES_ID,
  NOTICE_ID,
} from "../domain/element-ids";
import { AGES, AREA_NAMES, AREAS } from "../domain/event-filters";
import type {
  FieldMistakes,
  SubmissionForm,
  SubmissionMistakes,
} from "../domain/submission";
import type { SubmissionNotice } from "../domain/submission-step";
import { accountTexts } from "../texts/accounts-bg";
import {
  fieldLabels,
  formatAgeChoice,
  submissionNotices,
  texts,
} from "../texts/bg";
import { MAIN_BUTTON } from "./buttons";
import { FormField, Mistake, TICK_BOX, tickBoxLook } from "./form-field";
import { PageOpening } from "./page-opening";
import { FormPart, PART_COLUMNS } from "./form-part";
import { KindChoice, type WrittenKind } from "./kind-choice";
import { Notice } from "./notice";
import { pageSides } from "./page-sides";
import { SubmissionDates } from "./submission-dates";
import { fieldMistakeText, SubmissionMistakeList } from "./submission-mistakes";
import { TrapField } from "./trap-field";

type Fields = {
  form: SubmissionForm;
  mistakes: SubmissionMistakes | null;
};

/** „Безплатно“, which switches off the price fields. */
export type FreeTick = {
  /** False until scripts run, so without them the fields can be used. */
  isTicked: boolean;
  /** For when it may have changed. */
  read: () => void;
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
  writtenKind,
  freeTick,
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
  writtenKind: WrittenKind;
  freeTick: FreeTick;
  /** Moves the focus to the field with this ID. */
  onGoToField: (id: string) => void;
}) {
  const fields = { form, mistakes };

  return (
    <main>
      <PageOpening
        hasStar
        heading={heading}
        headingId={FORM_HEADING_ID}
        autoFocus={focusId === FORM_HEADING_ID}
        isWide
      >
        <p className="mt-2">{intro}</p>
      </PageOpening>
      <div className={`pt-5 pb-8 ${pageSides(true)}`}>
        <div className="max-w-160">
          <p className="w-fit rounded-2xl bg-tile-sun px-4 py-3">
            {texts.noChildrenData}
          </p>
          {hasAccounts && accountEmail === null && (
            <p className="mt-2">
              {accountTexts.signInToFollow}{" "}
              <a href="/sign-in" className="inline-block py-2 underline">
                {accountTexts.signInTitle}
              </a>
            </p>
          )}
          {notice && (
            <div className="mt-6">
              <Notice autoFocus={focusId === NOTICE_ID}>
                {submissionNotices[notice]}
              </Notice>
            </div>
          )}
          {mistakes && (
            <SubmissionMistakeList
              form={form}
              mistakes={mistakes}
              autoFocus={focusId === MISTAKES_ID}
              onGoToField={onGoToField}
            />
          )}
        </div>
        {/* The focus goes to what is new, so the page needn't go to its top. */}
        <Form
          method="post"
          noValidate
          preventScrollReset
          state={historyState}
          className="relative"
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
          <FormPart number={1} heading={texts.eventPart}>
            <TextField {...fields} name="title" required autoComplete="off" />
            <KindChoice
              chosen={form.category}
              mistake={fieldMistakeText("category", mistakes)}
              written={writtenKind}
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
          </FormPart>
          <SubmissionDates {...fields} focusId={focusId} waiting={waiting} />
          <FormPart number={3} heading={texts.placePart}>
            <TextField
              {...fields}
              name="venue"
              required
              hint={texts.venueHint}
              autoComplete="off"
            />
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
          </FormPart>
          <FormPart number={4} heading={texts.audiencePart}>
            <Range
              legend={texts.ageRange}
              names={["ageMin", "ageMax"]}
              mistakes={mistakes}
            >
              <Choice {...fields} name="ageMin" required options={AGE_OPTIONS} />
              <Choice {...fields} name="ageMax" options={AGE_OPTIONS} />
            </Range>
            <Price {...fields} freeTick={freeTick} />
          </FormPart>
          <FormPart number={5} heading={texts.organiserPart}>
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
          </FormPart>
          <div className={PART_COLUMNS}>
            <button
              type="submit"
              name="intent"
              value="preview"
              disabled={waiting}
              className={`w-full min-[68rem]:col-start-2 ${MAIN_BUTTON}`}
            >
              {texts.toPreview}
            </button>
          </div>
        </Form>
      </div>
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
  disabled,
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
    "autoComplete" | "inputMode" | "disabled"
  >) {
  return (
    <FormField
      id={fieldId(name)}
      label={fieldLabels[name]}
      required={required}
      withStar
      hint={hint}
      {...mistakeOf(name, mistakes)}
    >
      {(control) => (
        <input
          {...control}
          name={name}
          type={type}
          defaultValue={form[name]}
          autoComplete={autoComplete}
          inputMode={inputMode}
          disabled={disabled}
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
      {...mistakeOf(name, mistakes)}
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

const RANGE_FIELDS = ["ageMin", "ageMax", "priceMin", "priceMax"] as const;
type RangeField = (typeof RANGE_FIELDS)[number];
const isInRange = (name: string) =>
  (RANGE_FIELDS as readonly string[]).includes(name);

/** Fields side by side are too narrow for a mistake: `Range` writes it above. */
function mistakeOf(
  name: keyof FieldMistakes,
  mistakes: SubmissionMistakes | null,
) {
  const mistake = fieldMistakeText(name, mistakes);
  return isInRange(name)
    ? { mistakeElsewhere: mistake ? `${fieldId(name)}-mistake` : undefined }
    : { mistake };
}

/** Two fields side by side, from the lowest to the highest. */
function Range({
  legend,
  hint,
  names,
  mistakes,
  children,
}: {
  legend: string;
  hint?: string;
  names: RangeField[];
  mistakes: SubmissionMistakes | null;
  children: ReactNode;
}) {
  const hintId = `${fieldId(names[0])}-hint`;
  return (
    <fieldset
      aria-describedby={hint ? hintId : undefined}
      className="min-w-0"
    >
      <legend className="font-bold">{legend}</legend>
      {hint && (
        <p id={hintId} className="text-muted">
          {hint}
        </p>
      )}
      {names.map((name) => {
        const mistake = fieldMistakeText(name, mistakes);
        return (
          mistake && (
            <Mistake key={name} id={`${fieldId(name)}-mistake`}>
              {mistake}
            </Mistake>
          )
        );
      })}
      <div className="grid grid-cols-2 gap-3 has-disabled:opacity-45">
        {children}
      </div>
    </fieldset>
  );
}

function Price({ freeTick, ...fields }: Fields & { freeTick: FreeTick }) {
  const mistake = fieldMistakeText("free", fields.mistakes);
  const id = fieldId("free");
  const mistakeId = `${id}-mistake`;
  const { isTicked, read } = freeTick;

  // It may be ticked already when scripts start, or after the preview.
  useEffect(read, [read]);

  // Prices that are off aren't sent, so an answer has none. The last ones stay
  // in the fields for when the tick is taken back.
  const { free, priceMin, priceMax } = fields.form;
  const [kept, setKept] = useState({ priceMin, priceMax });
  const isWithoutPrices = free && !priceMin && !priceMax;
  if (
    !isWithoutPrices &&
    (kept.priceMin !== priceMin || kept.priceMax !== priceMax)
  ) {
    setKept({ priceMin, priceMax });
  }
  const priceFields = { ...fields, form: { ...fields.form, ...kept } };

  return (
    <div>
      <Range
        legend={texts.priceRange}
        hint={texts.priceHint}
        names={["priceMin", "priceMax"]}
        mistakes={fields.mistakes}
      >
        <TextField
          {...priceFields}
          name="priceMin"
          disabled={isTicked}
          inputMode="decimal"
          autoComplete="off"
        />
        <TextField
          {...priceFields}
          name="priceMax"
          disabled={isTicked}
          inputMode="decimal"
          autoComplete="off"
        />
      </Range>
      {mistake && <Mistake id={mistakeId}>{mistake}</Mistake>}
      <label
        htmlFor={id}
        className={`mt-3 ${tickBoxLook(mistake !== null)}`}
      >
        <input
          id={id}
          type="checkbox"
          name="free"
          value="yes"
          defaultChecked={fields.form.free}
          onChange={read}
          aria-describedby={mistake ? mistakeId : undefined}
          aria-invalid={mistake ? true : undefined}
          className={TICK_BOX}
        />
        {fieldLabels.free}
      </label>
    </div>
  );
}
