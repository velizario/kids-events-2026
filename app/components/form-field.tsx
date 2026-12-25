import type { ReactNode } from "react";

import { texts } from "../texts/bg";

/** What connects a control to its label, hint and mistake, and its look. */
type ControlProps = {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": true | undefined;
  "aria-required": true | undefined;
  className: string;
};

/** The classes of every field in which one writes or picks from a list. */
export const fieldLook = (invalid: boolean) =>
  `mt-2 block min-h-11 w-full min-w-0 rounded-2xl bg-field px-3 py-2 ${invalid ? "border-2 border-action" : "border border-b-2 border-field-line border-b-field-edge"}`;

/**
 * The classes of a tick box with its name, which stays in view because more
 * than one can be ticked. Without a mistake, the border can only be seen in the
 * high contrast mode of Windows.
 */
export const tickBoxLook = (invalid: boolean) =>
  `flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-choice px-4 py-2 has-checked:bg-tile-sun has-checked:font-bold ${invalid ? "border-2 border-action" : "border border-transparent"}`;
/** The classes of the box itself. */
export const TICK_BOX = "size-5 shrink-0 accent-ink";

/** A label, a hint, what is wrong, and the control that `children` makes. */
export function FormField({
  id,
  label,
  required,
  withStar = false,
  hint,
  mistake = null,
  mistakeElsewhere,
  children,
}: {
  id: string;
  label: string;
  required: boolean;
  /** A star marks what is required, instead of words at every field. */
  withStar?: boolean;
  hint?: string;
  /** What to do about it; null or left out if nothing is wrong. */
  mistake?: string | null;
  /** The ID of a mistake that is written elsewhere, because it is about more. */
  mistakeElsewhere?: string;
  children: (control: ControlProps) => ReactNode;
}) {
  const hintId = `${id}-hint`;
  const mistakeId = `${id}-mistake`;
  const describing = [
    hint && hintId,
    mistake && mistakeId,
    mistakeElsewhere,
  ].filter(Boolean);
  const invalid = mistake !== null || mistakeElsewhere !== undefined;

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="font-bold">
        {label}
        {withStar ? (
          required && <Star />
        ) : (
          <span className="font-normal">
            {" "}
            ({required ? texts.required : texts.optional})
          </span>
        )}
      </label>
      {hint && (
        <p id={hintId} className="text-muted">
          {hint}
        </p>
      )}
      {mistake && <Mistake id={mistakeId}>{mistake}</Mistake>}
      {children({
        id,
        "aria-describedby": describing.join(" ") || undefined,
        "aria-invalid": invalid || undefined,
        "aria-required": (withStar && required) || undefined,
        className: fieldLook(invalid),
      })}
    </div>
  );
}

/** After a label. Screen readers hear "required" from the field instead. */
export function Star() {
  return (
    <span aria-hidden="true" className="text-action">
      {" "}
      *
    </span>
  );
}

/** What the star means, for the top of a form that uses it. */
export function StarExplanation() {
  return (
    <p className="mt-2">
      {texts.starExplanation.before}{" "}
      <strong className="text-action">*</strong> {texts.starExplanation.after}
    </p>
  );
}

export function Mistake({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="mt-1 font-bold text-action">
      {children}
    </p>
  );
}
