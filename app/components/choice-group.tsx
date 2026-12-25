import type { ReactNode } from "react";

import { Mistake, Star } from "./form-field";
import { Tick } from "./tick";

/** A required choice of one, with all options in view as radio buttons. */
export function ChoiceGroup({
  id,
  name,
  label,
  options,
  chosen,
  mistake,
  autoFocus = false,
  isList = false,
  onChoose,
  children,
}: {
  /** Of the first radio button, so that a link and the focus lead there. */
  id: string;
  name: string;
  label: string;
  options: { value: string; name: string }[];
  /** The value that is chosen at first; any other text chooses none. */
  chosen: string;
  /** What to do about it; null if nothing is wrong. */
  mistake: string | null;
  autoFocus?: boolean;
  /** One below the other, for longer names. */
  isList?: boolean;
  /** After a visitor has chosen another one. */
  onChoose?: () => void;
  /** Another way to choose, below the buttons. */
  children?: ReactNode;
}) {
  const mistakeId = `${id}-mistake`;

  return (
    <fieldset
      role="radiogroup"
      aria-required="true"
      aria-invalid={mistake ? true : undefined}
      aria-describedby={mistake ? mistakeId : undefined}
      className="min-w-0"
    >
      <legend className="font-bold">
        {label}
        <Star />
      </legend>
      {mistake && <Mistake id={mistakeId}>{mistake}</Mistake>}
      <div className={`mt-2 gap-2 ${isList ? "grid" : "flex flex-wrap"}`}>
        {options.map((option, index) => (
          // The border can only be seen in the high contrast mode of Windows.
          <label
            key={option.value}
            className="relative flex min-h-11 items-center gap-2 rounded-full border border-transparent bg-choice px-4 py-2 has-checked:bg-tile-sun has-checked:font-bold has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-action"
          >
            {/* Not seen, but it covers the whole button. */}
            <input
              id={index === 0 ? id : undefined}
              type="radio"
              name={name}
              value={option.value}
              defaultChecked={option.value === chosen}
              autoFocus={autoFocus && index === 0}
              onChange={onChoose}
              className="peer absolute inset-0 size-full cursor-pointer opacity-0"
            />
            <span className="hidden peer-checked:block">
              <Tick />
            </span>
            {option.name}
          </label>
        ))}
      </div>
      {children}
    </fieldset>
  );
}
