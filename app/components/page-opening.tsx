import type { ReactNode, Ref } from "react";

import { StarExplanation } from "./form-field";
import { pageSides } from "./page-sides";

/** The start of a page: its name, what it is for, and what the star means. */
export function PageOpening({
  heading,
  headingId,
  headingRef,
  autoFocus = false,
  hasStar = false,
  isWide = false,
  children,
}: {
  heading: string;
  /** For moving the focus to the heading, by its ID or directly. */
  headingId?: string;
  headingRef?: Ref<HTMLHeadingElement>;
  autoFocus?: boolean;
  /** A field below is marked with a star. */
  hasStar?: boolean;
  /** The page uses the width of the screen, as the header above it. */
  isWide?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-br-[5rem] bg-sky">
      <div className={`pt-3 pb-6 ${pageSides(isWide)}`}>
        <h1
          id={headingId}
          ref={headingRef}
          tabIndex={-1}
          autoFocus={autoFocus}
          className={`text-[2.75rem] outline-hidden ${isWide ? "min-[68rem]:text-[4rem]" : ""}`}
        >
          {heading}
        </h1>
        <div className="max-w-160">
          {children}
          {hasStar && <StarExplanation />}
        </div>
      </div>
    </div>
  );
}
