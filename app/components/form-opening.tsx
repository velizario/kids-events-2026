import type { ReactNode } from "react";

import { StarExplanation } from "./form-field";
import { pageSides } from "./page-sides";

/** The start of a page with a form: its name, what it is for, and the star. */
export function FormOpening({
  heading,
  headingId,
  autoFocus = false,
  isWide = false,
  children,
}: {
  heading: string;
  /** For moving the focus to the heading. */
  headingId?: string;
  autoFocus?: boolean;
  /** The form uses the width of the screen, as the header above it. */
  isWide?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-br-[5rem] bg-sky">
      <div className={`pt-3 pb-6 ${pageSides(isWide)}`}>
        <h1
          id={headingId}
          tabIndex={-1}
          autoFocus={autoFocus}
          className={`text-[2.75rem] outline-hidden ${isWide ? "min-[68rem]:text-[4rem]" : ""}`}
        >
          {heading}
        </h1>
        <div className="max-w-160">
          {children}
          <StarExplanation />
        </div>
      </div>
    </div>
  );
}
